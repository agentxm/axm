import { createHash } from "node:crypto";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import type * as PlatformError from "effect/PlatformError";
import * as Ref from "effect/Ref";
import * as Sink from "effect/Sink";
import * as Stream from "effect/Stream";
import * as semver from "semver";
import {
  type ExecutableReplacementLease,
  type ScriptExecutableInstallerService,
  type StagedExecutable,
  type UpgradeExecutionObserverService,
} from "../../../application/index.js";
import type { SubprocessService } from "../subprocess/subprocess.js";
import { makeCommandRunner } from "../subprocess/command-evidence.js";
import { acquireUpgradeLock, updateLockBackup } from "./lock.js";
import { nativeUpgradeFailure } from "./failure.js";
import { isNotFound } from "@agentxm/host-primitives";
import { withWork } from "@agentxm/host-primitives/work-observation";

/** Own only native resource lifetime; the application chooses replacement and acceptance. */
export const makeScriptExecutableInstaller = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  subprocess: SubprocessService,
  observeCommand: UpgradeExecutionObserverService["command"],
): ScriptExecutableInstallerService => {
  const run = makeCommandRunner(subprocess, observeCommand);
  return {
    inspect: (executablePath, purpose, workingDirectory) =>
      Effect.gen(function* () {
        const command = yield* run(purpose, executablePath, ["--version"], workingDirectory, {
          timeoutMs: 10_000,
        });
        return {
          command,
          reportedVersion: command.exitCode === 0 ? semver.valid(command.stdout.trim()) : null,
        };
      }),
    acquire: (executablePath) =>
      Effect.gen(function* () {
        const targetPath = yield* fs.realPath(executablePath).pipe(
          Effect.catchIf(isNotFound, () =>
            fs
              .realPath(path.dirname(executablePath))
              .pipe(Effect.map((directory) => path.join(directory, path.basename(executablePath)))),
          ),
          Effect.mapError((cause) => nativeUpgradeFailure("resolve-executable", cause)),
        );
        const lock = yield* Effect.acquireRelease(acquireUpgradeLock(fs, targetPath), (result) =>
          result.acquired ? fs.remove(result.path).pipe(Effect.ignore) : Effect.void,
        );
        if (!lock.acquired) return null;
        return {
          targetPath,
          stage: (bytes) =>
            Effect.gen(function* () {
              const targetDirectory = path.dirname(targetPath);
              const directory = yield* fs
                .makeTempDirectoryScoped({
                  directory: targetDirectory,
                  prefix: ".axm-upgrade-",
                })
                .pipe(Effect.mapError((cause) => nativeUpgradeFailure("stage-directory", cause)));
              const temporaryPath = path.join(
                directory,
                process.platform === "win32" ? "axm.exe" : "axm",
              );
              const now = yield* Clock.currentTimeMillis;
              const backupPath = path.join(
                targetDirectory,
                `.axm-backup-${String(process.pid)}-${String(now)}${process.platform === "win32" ? ".exe" : ""}`,
              );
              const needsRestoration = yield* Ref.make(false);
              const restore = Effect.uninterruptible(
                Effect.gen(function* () {
                  if (process.platform === "win32") yield* fs.remove(targetPath, { force: true });
                  yield* fs.rename(backupPath, targetPath);
                  yield* Ref.set(needsRestoration, false);
                }).pipe(
                  Effect.mapError((cause) =>
                    nativeUpgradeFailure("restore-original", cause, backupPath),
                  ),
                ),
              );
              yield* Effect.addFinalizer((exit) =>
                Effect.gen(function* () {
                  // Typed failures are handled by the application, including an
                  // explicit restoration failure that must keep its backup.
                  if (
                    (Exit.hasInterrupts(exit) || Exit.hasDies(exit)) &&
                    (yield* Ref.get(needsRestoration))
                  ) {
                    yield* restore.pipe(
                      Effect.catch(() =>
                        Effect.logError(
                          `Executable replacement could not restore its backup: ${backupPath}`,
                        ),
                      ),
                    );
                  }
                }),
              );
              const stageFailed = (cause: PlatformError.PlatformError) =>
                nativeUpgradeFailure("stage-executable", cause);
              const hash = createHash("sha256");
              let size = 0;
              yield* bytes.pipe(
                Stream.tap((chunk) =>
                  Effect.sync(() => {
                    hash.update(chunk);
                    size += chunk.byteLength;
                  }),
                ),
                Stream.run(
                  fs
                    .sink(temporaryPath, { flag: "wx", mode: 0o600 })
                    .pipe(Sink.mapError(stageFailed)),
                ),
              );
              const sha256Hex = yield* Effect.sync(() => hash.digest("hex")).pipe(
                withWork("axm.update.integrity", {
                  attributes: { "axm.work.bytes": size, "axm.work.executed": 1 },
                }),
              );
              if (process.platform !== "win32")
                yield* fs.chmod(temporaryPath, 0o755).pipe(Effect.mapError(stageFailed));
              return {
                sha256Hex,
                path: temporaryPath,
                backupPath,
                protectOriginal: Effect.uninterruptible(
                  Effect.gen(function* () {
                    if (process.platform === "win32") {
                      yield* updateLockBackup(fs, lock.path, targetPath, backupPath);
                      yield* fs.rename(targetPath, backupPath);
                    } else {
                      yield* fs.copyFile(targetPath, backupPath);
                      yield* updateLockBackup(fs, lock.path, targetPath, backupPath);
                    }
                    yield* Ref.set(needsRestoration, true);
                  }).pipe(
                    Effect.mapError((cause) => nativeUpgradeFailure("protect-original", cause)),
                  ),
                ),
                replace: fs.rename(temporaryPath, targetPath).pipe(
                  Effect.mapError((cause) => nativeUpgradeFailure("replace-executable", cause)),
                  Effect.uninterruptible,
                ),
                restore,
                accept: Effect.uninterruptible(
                  fs
                    .remove(backupPath)
                    .pipe(Effect.ignore, Effect.andThen(Ref.set(needsRestoration, false))),
                ),
              } satisfies StagedExecutable;
            }),
        } satisfies ExecutableReplacementLease;
      }),
  };
};
