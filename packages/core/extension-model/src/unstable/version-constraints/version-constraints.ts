import * as Schema from "effect/Schema";
import * as Option from "effect/Option";
import * as semver from "semver";

/**
 * Minimal version entry shape used for range resolution.
 * Compatible with the full VersionEntry from the registry module.
 */
export interface VersionEntryLike {
  readonly version: Version;
}

/**
 * Canonical strict semver pattern from semver.org.
 *
 * Equivalent to `semver.valid(value) === value`: rejects leading `v`,
 * whitespace, partial versions, and leading-zero numeric identifiers.
 */
export const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/u;

const SEMVER_RANGE_PATTERN = /^[~^<>=*xXvV0-9A-Za-z+| .-]+$/u;

/**
 * Schema for an exact semver version (no ranges).
 */
export const VersionSchema = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(SEMVER_PATTERN, {
      message: "Expected a semver version (e.g., 1.0.0)",
    }),
  ),
  Schema.annotate({
    identifier: "Version",
    title: "Version",
    description: "A semver version like 1.0.0. Ranges are not allowed here.",
    examples: ["1.0.0", "2.3.1", "0.1.0-beta.1"],
    message: "Expected a semver version (e.g., 1.0.0)",
  }),
  Schema.brand("Version"),
);

/**
 * Inferred type for an exact semver version.
 */
export type Version = Schema.Schema.Type<typeof VersionSchema>;

/**
 * Schema for a semver version range, including exact versions and range expressions.
 */
export const VersionRangeSchema = Schema.NonEmptyString.pipe(
  Schema.check(
    Schema.makeFilter((value: string) => {
      const normalized = semver.validRange(value);
      return normalized !== null ? undefined : `Expected a semver version range, got: ${value}`;
    }),
  ),
  Schema.check(
    Schema.isPattern(SEMVER_RANGE_PATTERN, {
      message: "Expected a semver version range (e.g., ^1.0.0)",
    }),
  ),
  Schema.annotate({
    identifier: "VersionRange",
    title: "Version Range",
    description:
      'A semver version range like ^1.0.0, ~2.3.0, >=1.0.0 <3.0.0, or an exact version 1.2.3. Use "*" to always resolve to the latest available version.',
    examples: ["^1.0.0", "~2.4", ">=1 <3", "1.2.3", "*"],
    message: "Expected a semver version range (e.g., ^1.0.0)",
  }),
  Schema.brand("VersionRange"),
);

/**
 * Inferred type for a semver version range.
 */
export type VersionRange = Schema.Schema.Type<typeof VersionRangeSchema>;

/**
 * Decode a canonical exact version. Throws on malformed versions, partials and ranges.
 *
 * @example
 * ```ts
 * import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
 * decodeVersionSync("1.2.0");
 * ```
 */
export const decodeVersionSync = Schema.decodeUnknownSync(VersionSchema);

/**
 * Decode an exact version or semver range. Throws on invalid or empty constraints.
 *
 * @example
 * ```ts
 * import { decodeVersionRangeSync } from "@agentxm/extension-model/unstable/version-constraints";
 * decodeVersionRangeSync("^1.2.0");
 * ```
 */
export const decodeVersionRangeSync = Schema.decodeUnknownSync(VersionRangeSchema);

/**
 * Decode a value as a semver version range, or none when it is not one.
 *
 * @example
 * ```ts
 * import { decodeVersionRangeOption } from "@agentxm/extension-model/unstable/version-constraints";
 * decodeVersionRangeOption("^1.2.0");
 * ```
 */
export const decodeVersionRangeOption = Schema.decodeUnknownOption(VersionRangeSchema);

/**
 * Check whether semver accepts a range. Semver treats empty input as a wildcard. Use
 * decodeVersionRangeOption when the narrower manifest grammar is required.
 *
 * @example
 * ```ts
 * import { isValidVersionRange } from "@agentxm/extension-model/unstable/version-constraints";
 * isValidVersionRange(">=1 <3"); // true
 * ```
 */
export const isValidVersionRange = (range: string): boolean => semver.validRange(range) !== null;

/**
 * Find a range that preserves every constraint. Invalid or disjoint constraints yield
 * undefined and an empty list yields the wildcard.
 *
 * @example
 * ```ts
 * import { intersectVersionConstraints } from "@agentxm/extension-model/unstable/version-constraints";
 * intersectVersionConstraints(["^1.0.0", ">=1.2.0"]);
 * ```
 */
export const intersectVersionConstraints = (
  constraints: ReadonlyArray<string>,
): string | undefined => {
  // A comparator conjunction admits a prerelease when *any* comparator names
  // its version tuple. Intersection instead requires *every contributor* to
  // admit that tuple, so preserve this information before flattening the sets.
  let intersections: Array<{
    readonly comparators: ReadonlyArray<semver.Comparator>;
    readonly prereleaseBases: ReadonlySet<string> | undefined;
  }> = [{ comparators: [], prereleaseBases: undefined }];
  for (const constraint of constraints) {
    const validRange = semver.validRange(constraint);
    if (validRange === null) return undefined;
    const range = new semver.Range(validRange);
    intersections = intersections.flatMap((current) =>
      range.set.flatMap((comparators) => {
        const combined = [...current.comparators, ...comparators];
        const candidate = combined
          .map((comparator) => comparator.value)
          .filter((value) => value.length > 0)
          .join(" ");
        if (semver.minVersion(candidate) === null) return [];
        const bases = new Set(
          comparators.flatMap((comparator) =>
            comparator.value !== "" && comparator.semver.prerelease.length > 0
              ? [`${comparator.semver.major}.${comparator.semver.minor}.${comparator.semver.patch}`]
              : [],
          ),
        );
        return [
          {
            comparators: combined,
            prereleaseBases:
              current.prereleaseBases === undefined
                ? bases
                : new Set([...current.prereleaseBases].filter((base) => bases.has(base))),
          },
        ];
      }),
    );
    if (intersections.length === 0) return undefined;
  }
  const ranges = intersections.flatMap(({ comparators, prereleaseBases }) => {
    const original = comparators
      .map((comparator) => comparator.value)
      .filter((value) => value.length > 0)
      .join(" ");
    const stable =
      comparators
        .map((comparator) => {
          if (comparator.value === "" || comparator.semver.prerelease.length === 0)
            return comparator.value;
          const base = `${comparator.semver.major}.${comparator.semver.minor}.${comparator.semver.patch}`;
          switch (comparator.operator) {
            case ">":
            case ">=":
              return `>=${base}`;
            case "<":
            case "<=":
              return `<${base}`;
            // An exact prerelease admits no stable version.
            default:
              return "<0.0.0-0";
          }
        })
        .filter((value) => value.length > 0)
        .join(" ") || "*";
    const candidates = [
      stable,
      ...[...(prereleaseBases ?? [])].map((base) => `${original} >=${base}-0 <${base}`),
    ];
    return candidates.filter((candidate) => semver.minVersion(candidate) !== null);
  });
  return ranges.length === 0 ? undefined : [...new Set(ranges)].join(" || ");
};

/**
 * Test a validated version against a semver range. Prereleases require an explicit comparator
 * naming the same version tuple.
 *
 * @example
 * ```ts
 * import { versionSatisfiesRange, decodeVersionSync, decodeVersionRangeSync } from "@agentxm/extension-model/unstable/version-constraints";
 * versionSatisfiesRange(decodeVersionSync("1.2.0"), decodeVersionRangeSync("^1.0.0"));
 * ```
 */
export const versionSatisfiesRange = (version: Version, range: VersionRange): boolean =>
  semver.satisfies(version, range);

/**
 * Keep the authored request or use the wildcard for an absent request. Validation remains
 * with the caller.
 *
 * @example
 * ```ts
 * import * as Option from "effect/Option";
 * import { normalizeVersionRequest } from "@agentxm/extension-model/unstable/version-constraints";
 * normalizeVersionRequest(Option.none()); // "*"
 * ```
 */
export const normalizeVersionRequest = (request: Option.Option<string>): string =>
  Option.getOrElse(request, () => "*");

/**
 * Whether a request names one exact version rather than a range.
 *
 * @example
 * ```ts
 * import { isExactVersionRequest } from "@agentxm/extension-model/unstable/version-constraints";
 * isExactVersionRequest("1.2.0"); // true
 * ```
 */
export const isExactVersionRequest = (request: string): boolean =>
  semver.valid(request) === request;

/**
 * Whether a version satisfies a normalized request: an exact request admits
 * only its own version, build metadata included; a range admits what
 * {@link versionSatisfiesRange} admits; an invalid request admits nothing.
 *
 * @example
 * ```ts
 * import { versionSatisfiesRequest } from "@agentxm/extension-model/unstable/version-constraints";
 * versionSatisfiesRequest("1.2.0", "^1.0.0"); // true
 * ```
 */
export const versionSatisfiesRequest = (version: string, request: string): boolean =>
  isExactVersionRequest(request) ? version === request : semver.satisfies(version, request);

/**
 * Select the highest version the range admits, independent of input order.
 * An absent range admits what `*` admits; an invalid range admits nothing.
 * An empty selection returns None. The selected entry retains all its fields.
 *
 * @example
 * ```ts
 * import * as Option from "effect/Option";
 * import { resolveVersionInRange, decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
 * const entries = [{ version: decodeVersionSync("1.2.0"), label: "stable" }];
 * resolveVersionInRange(entries, Option.some("^1.0.0"));
 * ```
 */
export const resolveVersionInRange = <T extends VersionEntryLike>(
  versions: ReadonlyArray<T>,
  range: Option.Option<string>,
): Option.Option<T> => {
  const decoded = decodeVersionRangeOption(normalizeVersionRequest(range));
  if (Option.isNone(decoded)) return Option.none();

  let selected: T | undefined;
  for (const version of versions) {
    if (!versionSatisfiesRange(version.version, decoded.value)) continue;
    if (selected === undefined || semver.compareBuild(version.version, selected.version) > 0) {
      selected = version;
    }
  }

  return Option.fromUndefinedOr(selected);
};
