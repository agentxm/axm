import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as semver from "semver";

import type { InstallMethodType } from "./installation.js";

/** The relationship between the installed version and the proposed release. */
export const VersionRelationSchema = Schema.Literals([
  "upgrade-available",
  "current",
  "local-newer",
  "unknown-local",
]);
export type VersionRelation = typeof VersionRelationSchema.Type;

/** Exact requests admit only already-normalized stable semantic versions. */
export const normalizeExactVersion = (requestedVersion: string): string | null => {
  if (requestedVersion.startsWith("v")) return null;
  const normalized = semver.valid(requestedVersion);
  return normalized !== null &&
    normalized === requestedVersion &&
    semver.prerelease(normalized) === null
    ? normalized
    : null;
};

/**
 * Compare the installed version to a valid semantic version. An invalid local version gives
 * unknown-local. An invalid target can throw.
 *
 * @example
 * ```ts
 * import { classifyVersionRelation } from "@agentxm/cli-maintenance/self-update/domain"
 *
 * classifyVersionRelation("1.0.0", "1.2.0")
 * ```
 */
export const classifyVersionRelation = (
  localVersion: string | null,
  targetVersion: string,
): { readonly localVersion: string | null; readonly versionRelation: VersionRelation } => {
  const validLocal = localVersion === null ? null : semver.valid(localVersion);
  if (validLocal === null) {
    return { localVersion: null, versionRelation: "unknown-local" };
  }
  const comparison = semver.compare(validLocal, targetVersion);
  return {
    localVersion: validLocal,
    versionRelation:
      comparison < 0 ? "upgrade-available" : comparison > 0 ? "local-newer" : "current",
  };
};

export interface PlatformBinaryInfo {
  readonly binaryName: string;
  readonly platform: string;
  readonly arch: string;
}

const SUPPORTED_TARGETS: ReadonlyArray<PlatformBinaryInfo> = [
  { platform: "darwin", arch: "arm64", binaryName: "axm-darwin-arm64" },
  { platform: "darwin", arch: "x64", binaryName: "axm-darwin-x64" },
  { platform: "linux", arch: "arm64", binaryName: "axm-linux-arm64" },
  { platform: "linux", arch: "x64", binaryName: "axm-linux-x64" },
  { platform: "win32", arch: "x64", binaryName: "axm-windows-x64.exe" },
];

/**
 * Look up a distribution binary by host and architecture. Unsupported combinations yield None.
 *
 * @example
 * ```ts
 * import { resolvePlatformBinary } from "@agentxm/cli-maintenance/self-update/domain"
 *
 * resolvePlatformBinary("linux", "x64")
 * ```
 */
export const resolvePlatformBinary = (platform: string, arch: string) => {
  const target = SUPPORTED_TARGETS.find(
    (candidate) => candidate.platform === platform && candidate.arch === arch,
  );
  return Option.fromUndefinedOr(target);
};

export type UpgradeAction = "noop-current" | "noop-newer" | "refuse" | "mutate" | "manual";

/** Whether this installation has a supported automated upgrade path. */
export const isSupportedMethod = (method: InstallMethodType): boolean =>
  method._tag !== "Unknown" && (method._tag !== "Yarn" || method.managerMajorVersion === 1);

/**
 * Apply downgrade and reinstall policy before checking installer support. Unsupported
 * installers require a manual upgrade.
 *
 * @example
 * ```ts
 * import { decideUpgrade, Yarn } from "@agentxm/cli-maintenance/self-update/domain"
 *
 * decideUpgrade("current", { reinstall: true, method: new Yarn({ importUrl: "file:///axm", managerMajorVersion: 1 }) })
 * ```
 */
export const decideUpgrade = (
  relation: VersionRelation,
  options: { readonly reinstall: boolean; readonly method: InstallMethodType },
): UpgradeAction => {
  if (relation === "local-newer") return options.reinstall ? "refuse" : "noop-newer";
  if (relation === "current" && !options.reinstall) return "noop-current";
  return isSupportedMethod(options.method) ? "mutate" : "manual";
};
