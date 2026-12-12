import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as ChildProcess from "effect/process/ChildProcess";
import { startLifecycleGitSource } from "../benchmarks/lifecycle-sources.js";
import { runVerificationCommand } from "./verification-process.js";

describe("benchmark fixture ownership", () => {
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
