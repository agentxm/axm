import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as Path from "effect/Path";
import { startLifecycleRegistry } from "../benchmarks/lifecycle-registry.js";
import * as ChildProcess from "effect/process/ChildProcess";
import { startLifecycleGitSource } from "../benchmarks/lifecycle-sources.js";
import { runVerificationCommand } from "./verification-process.js";

describe("benchmark fixture ownership", () => {
  it.live("keeps in-flight archive responses out of the next measurement", () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* files.makeTempDirectoryScoped();
      const directory = path.join(root, "extensions", "@acme", "skills", "bench-001");
      yield* files.makeDirectory(directory, { recursive: true });
      yield* files.writeFileString(path.join(directory, "index.json"), '{"versions":[]}');
      yield* files.writeFileString(path.join(directory, "1.0.0.zip"), "archive");
      const source = yield* startLifecycleRegistry(root, 250);
      const http = HttpClient.withScope(yield* HttpClient.HttpClient);
      const fetchArchive = http.get(
        source.url + "/v1/extensions/@acme/skills/bench-001/1.0.0/archive",
      );
      source.reset(true);
      const prior = yield* fetchArchive;
      source.reset(true);
      expect(yield* prior.text).toBe("archive");
      expect(source.timeline()).toEqual([]);
      expect(yield* (yield* fetchArchive).text).toBe("archive");
      expect(source.metrics()).toMatchObject({
        requests: 1,
        archiveBodies: 1,
        peakActiveArchiveBodies: 1,
      });
    }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, FetchHttpClient.layer])),
  );

  it.live.skipIf(process.platform === "win32")(
    "serves both revisions until the Git fixture scope closes",
    () =>
      Effect.gen(function* () {
        const files = yield* FileSystem.FileSystem;
        const root = yield* files.makeTempDirectoryScoped();
        const head = (url: string) =>
          runVerificationCommand(
            ChildProcess.make("git", ["ls-remote", url, "HEAD"], {
              cwd: root,
              env: { PATH: process.env["PATH"], HOME: root, GIT_CONFIG_NOSYSTEM: "1" },
            }),
          ).pipe(Effect.timeout("5 seconds"));
        const url = yield* Effect.scoped(
          Effect.gen(function* () {
            const source = yield* startLifecycleGitSource(root);
            const before = yield* head(source.url);
            yield* source.advance;
            expect((yield* head(source.url)).stdout).not.toBe(before.stdout);
            return source.url;
          }),
        );
        expect(yield* Effect.flip(head(url))).toMatchObject({ _tag: "VerificationCommandFailed" });
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
