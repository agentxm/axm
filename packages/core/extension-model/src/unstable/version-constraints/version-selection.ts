/**
 * Select a published extension release from domain facts.
 *
 * An exact request may select a yanked release; a range selects the highest
 * non-yanked release it admits. Transport metadata and consumer-specific
 * admission policies are outside this algorithm.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Option from "effect/Option";
import * as semver from "semver";

import type * as DateTime from "effect/DateTime";
import {
  isExactVersionRequest,
  normalizeVersionRequest,
  versionSatisfiesRequest,
  type VersionEntryLike,
} from "./version-constraints.js";

/** The release facts needed for selection, independent of index serialization. */
export interface ReleasedVersion extends VersionEntryLike {
  readonly yankedAt?: DateTime.Utc | undefined;
}

/**
 * Return matching releases in descending version order. Only exact requests may select yanked
 * releases. An absent request selects stable releases. No matches yield an empty list.
 *
 * @example
 * ```ts
 * import * as Option from "effect/Option";
 * import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
 * import { admittedReleases } from "@agentxm/extension-model/unstable/version-constraints/version-selection";
 * const releases = [{ version: decodeVersionSync("1.2.0") }];
 * admittedReleases(releases, Option.some("^1.0.0"));
 * ```
 */
export const admittedReleases = <T extends ReleasedVersion>(
  versions: ReadonlyArray<T>,
  request: Option.Option<string>,
): ReadonlyArray<T> => {
  const normalized = normalizeVersionRequest(request);
  const exact = isExactVersionRequest(normalized);
  return versions
    .filter(
      (entry) =>
        (exact || entry.yankedAt === undefined) &&
        versionSatisfiesRequest(entry.version, normalized),
    )
    .sort((left, right) => semver.compareBuild(right.version, left.version));
};

/**
 * Return the first matching release in descending version order, or None if no release
 * qualifies. An exact request can select a yanked release.
 *
 * @example
 * ```ts
 * import * as Option from "effect/Option";
 * import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
 * import { resolveVersionEntry } from "@agentxm/extension-model/unstable/version-constraints/version-selection";
 * const releases = [{ version: decodeVersionSync("1.2.0") }];
 * resolveVersionEntry(releases, Option.some("^1.0.0"));
 * ```
 */
export const resolveVersionEntry = <T extends ReleasedVersion>(
  versions: ReadonlyArray<T>,
  versionRange: Option.Option<string>,
): Option.Option<T> => Option.fromUndefinedOr(admittedReleases(versions, versionRange)[0]);

/**
 * Select the highest stable, non-yanked version regardless of publication order, returning
 * None when there is no eligible release.
 *
 * @example
 * ```ts
 * import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
 * import { selectVersion } from "@agentxm/extension-model/unstable/version-constraints/version-selection";
 * const releases = [{ version: decodeVersionSync("1.2.0") }];
 * selectVersion(releases);
 * ```
 */
export const selectVersion = <T extends ReleasedVersion>(
  versions: ReadonlyArray<T>,
): Option.Option<T> => resolveVersionEntry(versions, Option.none());
