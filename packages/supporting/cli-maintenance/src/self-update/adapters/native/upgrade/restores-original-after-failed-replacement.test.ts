import { Script } from "../../../domain/index.js";
import { describe, expect, it } from "@effect/vitest";

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Cause from "effect/Cause";
import * as Exit from "effect/Exit";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import { afterEach } from "vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";

import {
  LOCAL_VERSION,
  commandExited,
  makeUpgradeTrial,
  snapshotDirectory,
  upgradeBinary,
  type SubprocessInvocation,
} from "../testing.js";

describe("Interrupted or unverified script replacement", () => {
  const directories: Array<string> = [];
  afterEach(() => {
    for (const directory of directories.splice(0))
      fs.rmSync(directory, { recursive: true, force: true });
  });
  const installation = () => {
    const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "axm-upgrade-spec-")));
    directories.push(directory);
    const executable = path.join(directory, process.platform === "win32" ? "axm.exe" : "axm");
    fs.writeFileSync(executable, "Previously working AXM executable.\n", { mode: 0o755 });
    return { directory, executable, method: new Script({ execPath: executable }) };
  };
  it.effect("restores the original bytes and reports failed verification", () =>
    Effect.gen(function* () {
      const installed = installation();
      const before = snapshotDirectory(installed.directory);
      let installedChecks = 0;
      const upgrade = yield* makeUpgradeTrial({
        method: installed.method,
        respond: (invocation: SubprocessInvocation) => {
          if (invocation.executable !== installed.executable) return undefined;
          installedChecks += 1;
          return installedChecks === 1 ? commandExited("77.0.0\n") : undefined;
        },
      });
      const assessment = yield* upgrade.run();
      expect(snapshotDirectory(installed.directory)).toEqual(before);
      expect(assessment).toMatchObject({
        outcome: "failed",
        disposition: "rolled-back",
        mutation: { state: "rolled-back" },
        verification: { state: "mismatch", reportedVersion: LOCAL_VERSION },
      });
      expect(assessment.recovery.recommendedCommand).not.toBeNull();
      expect(upgrade.installMetaWrites).toEqual([]);
      expect(installedChecks).toBe(2);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect("restores before propagating a defect during installed verification", () =>
    Effect.gen(function* () {
      const installed = installation();
      const before = snapshotDirectory(installed.directory);
      const defect = new Error("Installed verification failed unexpectedly");
      const upgrade = yield* makeUpgradeTrial({
        method: installed.method,
        beforeReply: ({ executable }) =>
          executable === installed.executable ? Effect.die(defect) : Effect.void,
      });
      const exit = yield* Effect.exit(upgrade.run());
      expect(Exit.hasDies(exit)).toBe(true);
      if (Exit.isFailure(exit)) expect(Cause.squash(exit.cause)).toBe(defect);
      expect(snapshotDirectory(installed.directory)).toEqual(before);
      expect(upgrade.installMetaWrites).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  // The restore runs from the replacement's own finalizer, so a termination
  // that reaches the running fiber — which is how a delivered signal reaches
  // it — puts the original bytes back before anything else observes the
  // directory.
  it.effect("restores the original bytes when the replacement is terminated mid-verification", () =>
    Effect.gen(function* () {
      const installed = installation();
      const before = snapshotDirectory(installed.directory);
      const verificationStarted = yield* Deferred.make<void>();
      const upgrade = yield* makeUpgradeTrial({
        method: installed.method,
        respond: (invocation: SubprocessInvocation) =>
          invocation.executable === installed.executable ? commandExited("held\n") : undefined,
        beforeReply: (invocation: SubprocessInvocation) =>
          invocation.executable === installed.executable
            ? Effect.gen(function* () {
                yield* Deferred.succeed(verificationStarted, undefined);
                return yield* Effect.never;
              })
            : Effect.void,
      });
      const fiber = yield* upgrade.run().pipe(Effect.forkChild);
      yield* Deferred.await(verificationStarted);
      expect(fs.readFileSync(installed.executable)).toEqual(Buffer.from(upgradeBinary));
      yield* Fiber.interrupt(fiber);
      expect(snapshotDirectory(installed.directory)).toEqual(before);
      expect(upgrade.installMetaWrites).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
