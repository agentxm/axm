/** Local path and loopback Git sources for controlled lifecycle measurements. */

import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as ChildProcess from "effect/process/ChildProcess";
import * as FileSystem from "effect/FileSystem";
import * as Stream from "effect/Stream";
import { runVerificationCommand } from "../scripts/verification-process.js";
import { fixtureFailure } from "./observability-contract.js";
import { availablePort } from "./loopback.js";
import * as fs from "node:fs";
import * as path from "node:path";

const owner = "@acme";

export const writeSkillExtension = (root: string, name: string, body: string): string => {
  const packageRoot = path.join(root, "vendor", name);
  fs.mkdirSync(path.join(packageRoot, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(packageRoot, "skill.json"),
    `${JSON.stringify({ owner, type: "skill", name, version: "1.0.0", description: `The ${name} skill.` })}\n`,
  );
  fs.writeFileSync(
    path.join(packageRoot, "src", "SKILL.md"),
    `---\nname: "${name}"\ndescription: "The ${name} skill."\n---\n\n# ${name}\n\n${body}\n`,
  );
  return packageRoot;
};

export const startLifecycleGitSource = Effect.fnUntraced(function* (root: string) {
  const files = yield* FileSystem.FileSystem;
  const source = path.join(root, "git-source");
  const remote = path.join(root, "bench.git");
  const home = path.join(root, "git-author-home");
  const git = (args: ReadonlyArray<string>, cwd = source) =>
    runVerificationCommand(
      ChildProcess.make("git", args, {
        cwd,
        env: { PATH: process.env["PATH"], HOME: home, GIT_CONFIG_NOSYSTEM: "1" },
      }),
    ).pipe(Effect.timeout("30 seconds"), Effect.asVoid);
  yield* files.makeDirectory(source);
  yield* files.makeDirectory(home);
  yield* Effect.try({
    try: () => writeSkillExtension(source, "bench-git", "Accepted Git guidance."),
    catch: (cause) => fixtureFailure(String(cause)),
  });
  yield* git(["init", "--quiet", "--initial-branch=main"]);
  yield* git(["config", "user.email", "benchmark@example.invalid"]);
  yield* git(["config", "user.name", "Benchmark"]);
  yield* git(["add", "."]);
  yield* git(["commit", "--quiet", "-m", "accepted"]);
  yield* git(["clone", "--quiet", "--bare", source, remote], root);
  const port = yield* availablePort("127.0.0.1");
  const daemon = yield* ChildProcess.make(
    "git",
    [
      "daemon",
      "--verbose",
      "--reuseaddr",
      "--export-all",
      `--base-path=${root}`,
      "--listen=127.0.0.1",
      `--port=${String(port)}`,
      root,
    ],
    { stdin: "ignore", stdout: "ignore", forceKillAfter: "1 second" },
  );
  const ready = yield* Deferred.make<void>();
  // Keep stderr drained for the full daemon lifetime, even after readiness.
  yield* daemon.stderr.pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.runForEach((line) =>
      line.includes("Ready to rumble") ? Deferred.succeed(ready, undefined) : Effect.void,
    ),
    Effect.forkScoped,
  );
  yield* Effect.raceFirst(
    Deferred.await(ready),
    daemon.exitStatus.pipe(
      Effect.andThen(Effect.fail(fixtureFailure("Git benchmark daemon exited before readiness."))),
    ),
  ).pipe(Effect.timeout("5 seconds"));
  return {
    url: `git://127.0.0.1:${String(port)}/bench.git`,
    advance: Effect.gen(function* () {
      yield* files.writeFileString(
        path.join(source, "vendor", "bench-git", "src", "SKILL.md"),
        "\nNew Git guidance.\n",
        { flag: "a" },
      );
      yield* git(["add", "."]);
      yield* git(["commit", "--quiet", "-m", "newer"]);
      yield* git(["push", remote, "main"]);
    }),
  };
});
