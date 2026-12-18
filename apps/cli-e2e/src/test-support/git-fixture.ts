import * as net from "node:net";
import { withoutLocalGitEnvironment } from "@agentxm/client-e2e-utils";
import * as Data from "effect/Data";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as ChildProcess from "effect/process/ChildProcess";
import * as Stream from "effect/Stream";
import { runFixtureProcess, runInTestScope } from "./fixture-process.js";

class GitFixtureError extends Data.TaggedError("GitFixtureError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

// Git daemon accepts an explicit port but cannot report a kernel-selected port.
const availablePort = Effect.callback<number, GitFixtureError>((resume) => {
  const server = net.createServer();
  const failed = (cause: Error) =>
    resume(Effect.fail(new GitFixtureError({ message: "Cannot reserve Git fixture port", cause })));
  server.once("error", failed);
  server.listen(0, "127.0.0.1", () => {
    server.off("error", failed);
    const address = server.address();
    server.close((error) => {
      if (error !== undefined) return failed(error);
      if (address === null || typeof address === "string")
        return resume(
          Effect.fail(new GitFixtureError({ message: "Expected an allocated TCP port" })),
        );
      resume(Effect.succeed(address.port));
    });
  });
}).pipe(Effect.uninterruptible);

/** Own the repository, Git daemon and stderr observer until the CLI has finished. */
export const withGitFixture = (
  owner: string,
  onFetch: () => void,
  use: (url: string) => Promise<void>,
  packages: ReadonlyArray<{ readonly path: string; readonly name: string }> = [
    { path: "skill", name: "git-before-lock" },
  ],
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-git-fixture-" });
    const source = path.join(root, "source");
    const bare = path.join(root, "review.git");
    for (const entry of packages) {
      const packageRoot = path.join(source, entry.path);
      yield* fs.makeDirectory(path.join(packageRoot, "src"), { recursive: true });
      yield* fs.writeFileString(
        path.join(packageRoot, "skill.json"),
        JSON.stringify({ owner, type: "skill", name: entry.name, version: "1.0.0" }),
      );
      yield* fs.writeFileString(
        path.join(packageRoot, "src", "SKILL.md"),
        `---\nname: "${entry.name}"\ndescription: "Review source changes."\n---\n\n# Git before lock\n`,
      );
    }
    const env = withoutLocalGitEnvironment(process.env);
    for (const args of [
      ["init", "--quiet", "--initial-branch=main"],
      ["config", "user.email", "test@example.com"],
      ["config", "user.name", "Test"],
      ["add", "."],
      ["commit", "--quiet", "-m", "fixture"],
      ["clone", "--quiet", "--bare", source, bare],
    ]) {
      const result = yield* runFixtureProcess("git", args, source, env);
      if (result.code !== 0)
        return yield* new GitFixtureError({
          message: `Git fixture setup failed: ${result.stderr}`,
        });
    }
    const port = yield* availablePort;
    const daemon = yield* ChildProcess.make(
      "git",
      [
        "daemon",
        "--verbose",
        "--reuseaddr",
        "--export-all",
        `--base-path=${root}`,
        "--listen=127.0.0.1",
        `--port=${port}`,
        root,
      ],
      { env, stdin: "ignore", stdout: "ignore", forceKillAfter: "2 seconds" },
    );
    const ready = yield* Deferred.make<void>();
    const monitor = yield* daemon.stderr.pipe(
      Stream.decodeText(),
      Stream.splitLines,
      Stream.runForEach((line) => {
        if (line.includes("Ready to rumble"))
          return Deferred.succeed(ready, undefined).pipe(Effect.asVoid);
        return line.includes("Request upload-pack") ? Effect.sync(onFetch) : Effect.void;
      }),
      Effect.forkScoped,
    );
    yield* Effect.raceFirst(
      Deferred.await(ready),
      Fiber.join(monitor).pipe(
        Effect.andThen(
          Effect.fail(new GitFixtureError({ message: "Git daemon exited before readiness" })),
        ),
      ),
    ).pipe(Effect.timeout("5 seconds"));
    yield* Effect.tryPromise(() => use(`git://127.0.0.1:${port}/review.git`));
  }).pipe(runInTestScope);
