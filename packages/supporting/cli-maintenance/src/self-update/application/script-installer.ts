import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import type * as Stream from "effect/Stream";
import type { CommandRecord } from "./evidence.js";
import type { UpgradeFailed } from "./errors.js";

export interface ScriptReleaseSource {
  readonly binaryAssetUrl: string;
  readonly checksumAssetUrl: string;
}

export class ScriptReleaseAssets extends Context.Service<
  ScriptReleaseAssets,
  {
    readonly binary: (
      url: string,
      report: (received: number, total: number | undefined) => Effect.Effect<void>,
    ) => Stream.Stream<Uint8Array, UpgradeFailed>;
    readonly checksums: (url: string) => Effect.Effect<string, UpgradeFailed>;
  }
>()("@agentxm/cli-maintenance/self-update/application/script-installer/ScriptReleaseAssets") {}

interface ScriptExecutableObservation {
  readonly reportedVersion: string | null;
  readonly command: CommandRecord;
}

/**
 * A scoped restorable executable. Successful restoration consumes the backup.
 * Acceptance releases it. Interruption or a defect restores an unaccepted
 * replacement. Normal completion without acceptance preserves the installed
 * file and backup.
 */
export interface StagedExecutable {
  readonly sha256Hex: string;
  readonly path: string;
  readonly backupPath: string;
  readonly protectOriginal: Effect.Effect<void, UpgradeFailed>;
  readonly replace: Effect.Effect<void, UpgradeFailed>;
  readonly restore: Effect.Effect<void, UpgradeFailed>;
  readonly accept: Effect.Effect<void>;
}

export interface ExecutableReplacementLease {
  readonly targetPath: string;
  readonly stage: (
    bytes: Stream.Stream<Uint8Array, UpgradeFailed>,
  ) => Effect.Effect<StagedExecutable, UpgradeFailed, Scope.Scope>;
}

/** Lock and staging lifetimes belong to the caller's operation scope. */
export interface ScriptExecutableInstallerService {
  readonly acquire: (
    executablePath: string,
  ) => Effect.Effect<ExecutableReplacementLease | null, UpgradeFailed, Scope.Scope>;
  readonly inspect: (
    executablePath: string,
    purpose: "verification" | "rollback",
    workingDirectory: string,
  ) => Effect.Effect<ScriptExecutableObservation>;
}

export class ScriptExecutableInstaller extends Context.Service<
  ScriptExecutableInstaller,
  ScriptExecutableInstallerService
>()(
  "@agentxm/cli-maintenance/self-update/application/script-installer/ScriptExecutableInstaller",
) {}
