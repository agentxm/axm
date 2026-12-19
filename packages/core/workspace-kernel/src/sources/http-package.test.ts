import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import type { HttpArtifactSnapshot } from "@agentxm/extension-model/unstable/sources/http-artifact";
import { makeOperationRequestBudget, OperationRequestBudget } from "@agentxm/host-primitives";
import {
  MAX_BUFFERED_ARCHIVE_BYTES,
  makeOperationBufferedArchiveBudget,
  OperationBufferedArchiveBudget,
} from "@agentxm/registry-client";
import {
  makeOperationLifecycle,
  observeUnit,
  OperationLifecycle,
  subscribeLossless,
} from "../operations/index.js";
import { ArtifactHttpClient, httpArtifactDigest } from "./http-download.js";
import {
  acquireAcceptedHttpPackage,
  acquireHttpOffer,
  type HttpPackageOffer,
} from "./http-package.js";

const inventoryRefusals: ReadonlyArray<{
  readonly name: string;
  readonly paths: ReadonlyArray<string>;
  readonly detail: string;
}> = [
  {
    name: "a parent-relative path after a valid file",
    paths: ["SKILL.md", "notes.md", "../escape.md"],
    detail: "HTTP file inventory contains an unsafe path",
  },
  {
    name: "parent directories differing only in case",
    paths: ["SKILL.md", "Docs/a.md", "docs/b.md"],
    detail: "HTTP file inventory contains colliding parent paths",
  },
  {
    name: "files differing only in Unicode normalization",
    paths: ["SKILL.md", "café.md", "café.md"],
    detail: "HTTP file inventory contains colliding parent paths",
  },
];

it.effect.each(inventoryRefusals)(
  "refuses $name before downloading any file",
  ({ paths, detail }) =>
    Effect.gen(function* () {
      const client = HttpClient.make(() => Effect.die("Refused inventory reached transport"));
      const failure = yield* acquireHttpOffer({
        name: "review",
        format: "files",
        artifacts: paths.map((path, index) => ({
          path,
          url: new URL(`https://example.test/artifact-${index}`),
        })),
      }).pipe(Effect.provideService(ArtifactHttpClient, client), Effect.flip);
      expect(failure._tag).toBe("SourceNotResolvable");
      expect(failure.detail).toBe(detail);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

const inventory = {
  name: "review",
  format: "files",
  artifacts: ["SKILL.md", "docs/first", "docs/last"].map((path) => ({
    path,
    url: new URL(`https://skills.test/${path}`),
  })),
} satisfies HttpPackageOffer;

it.effect(
  "checks and replays overlapping file transfers in inventory order with one progress total",
  () =>
    Effect.gen(function* () {
      const budget = yield* makeOperationRequestBudget({ invocation: 3, origin: 2 });
      const expected = {
        format: "files",
        files: inventory.artifacts.map((artifact) => ({
          ...artifact,
          digest: httpArtifactDigest(new TextEncoder().encode(artifact.path)),
        })),
      } satisfies HttpArtifactSnapshot;
      for (const run of [acquireHttpOffer(inventory), acquireAcceptedHttpPackage(expected)]) {
        const lastStarted = yield* Deferred.make<void>();
        const completed: string[] = [];
        let active = 0;
        let peak = 0;
        const client = HttpClient.make((request, url, signal) =>
          Effect.gen(function* () {
            active++;
            peak = Math.max(active, peak);
            signal.addEventListener(
              "abort",
              () => {
                active--;
                completed.push(url.pathname);
              },
              { once: true },
            );
            if (url.pathname === "/SKILL.md") yield* Deferred.await(lastStarted);
            if (url.pathname === "/docs/last") yield* Deferred.succeed(lastStarted, undefined);
            return HttpClientResponse.fromWeb(request, new Response(url.pathname.slice(1)));
          }),
        );
        const lifecycle = yield* makeOperationLifecycle({ name: "Update", mode: "preview" });
        const progress: number[] = [];
        yield* subscribeLossless(lifecycle, (event) =>
          Effect.sync(() => {
            if (event._tag === "UnitProgress" && event.unit === "files" && event.total === 3) {
              progress.push(event.done);
            }
          }),
        );
        const selected = yield* observeUnit({ id: "transfer", label: "review" }, run).pipe(
          Effect.provideService(OperationLifecycle, lifecycle),
          Effect.provideService(OperationRequestBudget, budget),
          Effect.provideService(ArtifactHttpClient, client),
        );
        yield* lifecycle.settle("previewed");
        yield* lifecycle.drained.await;
        expect(active).toBe(0);
        expect(peak).toBe(2);
        expect(completed).toHaveLength(3);
        expect(completed[0]).toBe("/docs/first");
        expect(selected.snapshot).toEqual(expected);
        expect(progress).toEqual([0, 3]);
      }
    }).pipe(Effect.provide(NodeServices.layer)),
);

for (const outcome of ["overflow", "broken stream", "interruption"]) {
  it.effect(`discards an incomplete inventory and frees both worker slots on ${outcome}`, () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      const scratch = FileSystem.make({
        ...fs,
        makeTempDirectory: (opts) => fs.makeTempDirectory({ ...opts, directory: root }),
      });
      const requests = yield* makeOperationRequestBudget({ invocation: 2, origin: 2 });
      const buffers = yield* makeOperationBufferedArchiveBudget(4 * MAX_BUFFERED_ARCHIVE_BYTES);
      const together = yield* Deferred.make<void>();
      const reading = yield* Deferred.make<void>();
      const consumed = new Set<string>();
      const started: string[] = [];
      const released: string[] = [];
      const client = HttpClient.make((request, url, signal) =>
        Effect.gen(function* () {
          started.push(url.pathname);
          signal.addEventListener("abort", () => released.push(url.pathname), { once: true });
          if (started.length === 2) yield* Deferred.succeed(together, undefined);
          yield* Deferred.await(together);
          const body = new ReadableStream<Uint8Array>({
            start(controller) {
              if (outcome === "broken stream" && url.pathname === "/SKILL.md") {
                controller.error(new Error("connection closed"));
              } else {
                // Neither response ever finishes. Each chunk fits the limit individually.
                controller.enqueue(new Uint8Array(3));
              }
            },
            pull() {
              // The first chunk filled the queue. A pull means the reader consumed it.
              consumed.add(url.pathname);
              if (consumed.size === 2) Deferred.doneUnsafe(reading, Effect.void);
            },
          });
          return HttpClientResponse.fromWeb(request, new Response(body));
        }),
      );
      const acquisition = yield* acquireHttpOffer(inventory, {
        maxBytes: outcome === "overflow" ? 5 : 6,
      }).pipe(
        Effect.provideService(FileSystem.FileSystem, scratch),
        Effect.provideService(OperationRequestBudget, requests),
        Effect.provideService(OperationBufferedArchiveBudget, buffers),
        Effect.provideService(ArtifactHttpClient, client),
        Effect.scoped,
        Effect.flip,
        Effect.forkChild,
      );
      yield* Deferred.await(together);
      if (outcome === "interruption") {
        yield* Deferred.await(reading);
        yield* Fiber.interrupt(acquisition);
      } else {
        const failure = yield* Fiber.join(acquisition);
        expect(failure._tag).toBe(
          outcome === "overflow" ? "SourceNotResolvable" : "SourceNetworkFailure",
        );
      }
      expect(started).toHaveLength(2);
      expect(released.sort()).toEqual(started.sort());
      expect(yield* fs.readDirectory(root)).toEqual([]);
      // Both reservations must be reusable in this same operation.
      const probe = buffers.withBufferedArchive(
        requests.withAttempt(
          "https://skills.test",
          buffers.withBufferedArchive(requests.withAttempt("https://skills.test", Effect.void)),
        ),
      );
      yield* probe;
    }).pipe(Effect.provide(NodeServices.layer)),
  );
}
