import {
  MAX_ACQUIRED_TREE_BYTES,
  OperationScratchBudget,
  makeOperationScratchBudget,
} from "../../acquisition/index.js";
import { zipSync } from "fflate";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { ArtifactHttpClient, httpArtifactDigest } from "../http-download.js";
import { WELL_KNOWN_SCHEMA } from "../well-known-index.js";
import { withPreparationResources } from "../../workspace-state/index.js";
import { createHttpSourceHostProvider } from "./http.js";

const options = {
  type: "skill",
  names: [],
  owner: Option.none(),
  versionRange: Option.none(),
} as const;

describe("HTTP discovery scratch admission", () => {
  it.effect("shares an exact public snapshot, never the next operation or a mutable offer", () =>
    Effect.gen(function* () {
      const source = {
        type: "http",
        kind: "archive",
        url: new URL("https://example.test/pkg.zip"),
      } as const;
      let requests = 0;
      let content = "First";
      const client = HttpClient.make((request) =>
        Effect.sync(() => {
          requests++;
          return HttpClientResponse.fromWeb(
            request,
            new Response(
              zipSync(
                {
                  "review/SKILL.md": new TextEncoder().encode(
                    `---\nname: review\ndescription: Review fixture\n---\n# ${content}\n`,
                  ),
                },
                { mtime: new Date(2000, 0, 1) },
              ),
            ),
          );
        }),
      );
      const provider = createHttpSourceHostProvider();
      const original = yield* Effect.gen(function* () {
        const [ref] = yield* provider.find(source, options);
        if (ref?.refType !== "http") throw new Error("Missing archive selection");
        yield* provider.fetch(source, ref).pipe(Effect.scoped);
        yield* provider.fetch(source, ref).pipe(Effect.scoped);
        expect(requests).toBe(1);

        content = "Changed";
        const [updated] = yield* provider.find(source, options);
        if (updated?.refType !== "http") throw new Error("Missing updated selection");
        expect(updated.snapshot).not.toEqual(ref.snapshot);
        expect(requests).toBe(2);
        return ref;
      }).pipe(
        withPreparationResources,
        Effect.scoped,
        Effect.provideService(ArtifactHttpClient, client),
      );

      const failure = yield* provider
        .fetch(source, original)
        .pipe(
          withPreparationResources,
          Effect.scoped,
          Effect.provideService(ArtifactHttpClient, client),
          Effect.flip,
        );
      expect(failure).toMatchObject({
        category: "validation",
        detail: expect.stringContaining("accepted SHA-256"),
      });
      expect(requests).toBe(3);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "holds capacity until a shared directory is released, even after its first reader returns",
    () =>
      Effect.gen(function* () {
        const budget = yield* makeOperationScratchBudget(MAX_ACQUIRED_TREE_BYTES);
        const first = {
          type: "http",
          kind: "archive",
          url: new URL("https://example.test/first.zip"),
        } as const;
        const second = { ...first, url: new URL("https://example.test/second.zip") };
        const requests: string[] = [];
        const client = HttpClient.make((request) =>
          Effect.sync(() => {
            requests.push(request.url);
            return HttpClientResponse.fromWeb(
              request,
              new Response(
                zipSync({
                  "one/SKILL.md": new TextEncoder().encode(
                    "---\nname: one\ndescription: A test\n---\n# Test\n",
                  ),
                }),
              ),
            );
          }),
        );
        const provider = createHttpSourceHostProvider();
        const read = (source: typeof first) => provider.find(source, options).pipe(Effect.scoped);
        yield* Effect.gen(function* () {
          yield* Effect.gen(function* () {
            const [ref] = yield* read(first);
            if (ref?.refType !== "http") throw new Error("Missing selected package");
            yield* provider.fetch(first, ref).pipe(Effect.scoped);
            expect(yield* Effect.result(read(second))).toMatchObject({
              _tag: "Failure",
              failure: { detail: expect.stringContaining("scratch limit") },
            });
            expect(requests).toEqual([first.url.href]);
          }).pipe(withPreparationResources, Effect.scoped);
          yield* read(second);
          expect(requests).toEqual([first.url.href, second.url.href]);
        }).pipe(
          Effect.provideService(ArtifactHttpClient, client),
          Effect.provideService(OperationScratchBudget, budget),
        );
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("retains each offer's reservation and refuses the next offer before download", () =>
    Effect.gen(function* () {
      const bytes = new TextEncoder().encode("# Review\n");
      const index = JSON.stringify({
        $schema: WELL_KNOWN_SCHEMA,
        skills: ["one", "two"].map((name) => ({
          name,
          type: "skill-md",
          url: `${name}/SKILL.md`,
          digest: httpArtifactDigest(bytes),
        })),
      });
      const requests: string[] = [];
      const client = HttpClient.make((request) =>
        Effect.sync(() => {
          requests.push(request.url);
          return HttpClientResponse.fromWeb(
            request,
            new Response(request.url.endsWith("index.json") ? index : bytes),
          );
        }),
      );
      const budget = yield* makeOperationScratchBudget(MAX_ACQUIRED_TREE_BYTES);
      const failure = yield* createHttpSourceHostProvider()
        .find(
          { type: "http", kind: "index", url: new URL("https://example.test/index.json") },
          options,
        )
        .pipe(
          Effect.provideService(ArtifactHttpClient, client),
          Effect.provideService(OperationScratchBudget, budget),
          Effect.scoped,
          Effect.flip,
        );
      expect(failure).toMatchObject({ _tag: "SourceNotResolvable", category: "validation" });
      expect(failure.detail).toContain("scratch limit");
      expect(requests).toEqual([
        "https://example.test/index.json",
        "https://example.test/one/SKILL.md",
      ]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe("HTTP collection bounds", () => {
  it.effect("shares the retained entry limit across archive offers", () =>
    Effect.gen(function* () {
      const payload = zipSync({
        "SKILL.md": new TextEncoder().encode("# Review"),
        ...Object.fromEntries(
          Array.from(
            { length: 5_999 },
            (_, index) => [`asset-${index}`, new Uint8Array()] as const,
          ),
        ),
      });
      const index = JSON.stringify({
        $schema: WELL_KNOWN_SCHEMA,
        skills: ["one", "two"].map((name) => ({
          name,
          type: "archive",
          url: `${name}.zip`,
          digest: httpArtifactDigest(payload),
        })),
      });
      const client = HttpClient.make((request) =>
        Effect.sync(() =>
          HttpClientResponse.fromWeb(
            request,
            new Response(request.url.endsWith("index.json") ? index : payload),
          ),
        ),
      );
      const failure = yield* createHttpSourceHostProvider()
        .find(
          { type: "http", kind: "index", url: new URL("https://example.test/index.json") },
          options,
        )
        .pipe(Effect.provideService(ArtifactHttpClient, client), Effect.result);
      expect(failure).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "SourceNotResolvable", category: "validation" },
      });
      expect(failure).toMatchObject({ failure: { detail: expect.stringMatching(/entry limit/i) } });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
