/**
 * Discover companion extensions for a project directory.
 *
 * The read-only application API behind `axm discover`: the caller names the
 * project directory, the feature detects packages, consults the configured
 * Registry through the `RegistryClientFactory` port, and returns the typed
 * outcome the machine document is decoded from. Client construction belongs to
 * the composition root, so the requirement stays in `R`.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type { InvalidCommunityRequest } from "./community.js";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { ExtensionTypeSchema } from "@agentxm/extension-model/unstable/extensions/common";
import { PackageResourcePathSchema } from "@agentxm/extension-model/unstable/sources/types";
import { RegistryClientFactory } from "@agentxm/registry-client";

import { encodePurl, type DiscoverPackageResult } from "./discovery-model.js";
import { discover, type DiscoverResult } from "./discover.js";

export interface DiscoverExtensionsRequest {
  /** The project directory whose direct dependencies are inspected. */
  readonly projectDir: string;
  readonly directory?: string | undefined;
  readonly community?: readonly string[];
}

/** A local dependency observation failed before recommendations could be established. */
export class DependencyDiscoveryFailed extends Schema.TaggedError<DependencyDiscoveryFailed>()(
  "DependencyDiscoveryFailed",
  {
    category: Schema.Literals(["internal", "usage"]),
    detail: Schema.String,
    cause: Schema.Unknown,
  },
) {}

const DiscoveredExtensionSchema = Schema.Struct({
  ref: Schema.optionalKey(Schema.String),
  nativeName: Schema.optionalKey(Schema.String),
  reason: Schema.optionalKey(Schema.String),
  conflicts: Schema.Array(Schema.String),
  declarationIndexes: Schema.Array(Schema.Number),
  previews: Schema.Array(Schema.Array(Schema.String)),
  recommended: Schema.Boolean,
  embedded: Schema.NullOr(Schema.Boolean),
  source: Schema.Union([
    Schema.Struct({ type: Schema.Literal("registry"), url: Schema.String }),
    Schema.Struct({
      type: Schema.Literal("git"),
      url: Schema.String,
      path: Schema.optionalKey(Schema.String),
      revision: Schema.optionalKey(Schema.String),
    }),
    Schema.Struct({ type: Schema.Literal("path"), path: Schema.String }),
    Schema.Struct({ type: Schema.Literal("package"), path: PackageResourcePathSchema }),
  ]),
  resolved: Schema.Boolean,
  owner: Schema.optional(Schema.String),
  type: ExtensionTypeSchema,
  name: Schema.optional(Schema.String),
  resolution: Schema.optional(
    Schema.Union([
      Schema.Struct({ type: Schema.Literal("registry"), version: Schema.String }),
      Schema.Struct({
        type: Schema.Literal("git"),
        url: Schema.String,
        path: Schema.optionalKey(Schema.String),
        revision: Schema.optionalKey(Schema.String),
      }),
      Schema.Struct({ type: Schema.Literal("path"), path: Schema.String }),
    ]),
  ),
  attestedBy: Schema.Array(Schema.Literals(["extension", "package"])),
  official: Schema.NullOr(Schema.Boolean),
  packageVersionInRange: Schema.optionalKey(Schema.Boolean),
});

const DiscoveredPackageSchema = Schema.Struct({
  package: Schema.String,
  keys: Schema.Array(Schema.String),
  extensions: Schema.Array(DiscoveredExtensionSchema),
});

/** The machine document `axm discover` emits. */
export const DiscoverOutputSchema = Schema.Struct({
  items: Schema.Array(DiscoveredPackageSchema),
  count: Schema.Number,
  totalDetected: Schema.Number,
  candidateCount: Schema.Number,
  coverage: Schema.Struct({
    local: Schema.Literals(["complete", "incomplete"]),
    community: Schema.Literals(["not-requested", "complete", "incomplete"]),
  }),
  diagnostics: Schema.Array(
    Schema.Struct({
      ecosystem: Schema.String,
      keys: Schema.Array(Schema.String),
      path: Schema.optionalKey(Schema.String),
      index: Schema.optionalKey(Schema.Number),
      reason: Schema.String,
      recovery: Schema.String,
    }),
  ),
  registryAvailable: Schema.Boolean,
});
export type DiscoverOutput = typeof DiscoverOutputSchema.Type;

export interface DiscoverExtensionsResult {
  /** The typed outcome document. */
  readonly document: DiscoverOutput;
  /** Detected packages with their recommendation entries, for rendering. */
  readonly packages: ReadonlyArray<DiscoverPackageResult>;
  /** Whether the Registry answered; local declarations stand alone when it did not. */
  readonly registryAvailable: boolean;
}

const sourceDocument = (source: DiscoverPackageResult["extensions"][number]["source"]) => {
  switch (source.type) {
    case "registry":
      return { type: source.type, url: source.url.href };
    case "git":
      return {
        type: source.type,
        url: source.url.href,
        ...(source.path === undefined ? {} : { path: source.path }),
        ...(source.revision === undefined ? {} : { revision: source.revision }),
      };
    case "path":
    case "package":
      return source;
  }
};

const resolutionDocument = (
  resolution: NonNullable<DiscoverPackageResult["extensions"][number]["extension"]>["resolution"],
) => {
  switch (resolution.type) {
    case "registry":
      return resolution;
    case "git":
      return {
        type: resolution.type,
        url: resolution.url.href,
        ...(resolution.path === undefined ? {} : { path: resolution.path }),
        ...(resolution.revision === undefined ? {} : { revision: resolution.revision }),
      };
    case "path":
      return resolution;
  }
};

const toDocument = (result: DiscoverResult): DiscoverOutput => ({
  items: result.packages.map((pkg) => ({
    package: encodePurl(pkg.detectedPackage),
    keys: pkg.keys,
    extensions: pkg.extensions.map((entry) => ({
      ...(entry.ref === undefined ? {} : { ref: entry.ref }),
      type: entry.type,
      ...(entry.nativeName === undefined ? {} : { nativeName: entry.nativeName }),
      ...(entry.reason === undefined ? {} : { reason: entry.reason }),
      recommended: entry.recommended,
      embedded: entry.embedded,
      previews: entry.previews,
      declarationIndexes: entry.declarationIndexes,
      conflicts: entry.conflicts,
      source: sourceDocument(entry.source),
      resolved: entry.resolved,
      ...(entry.extension?.owner === undefined ? {} : { owner: entry.extension.owner }),
      ...(entry.extension?.name === undefined ? {} : { name: entry.extension.name }),
      ...(entry.extension?.resolution === undefined
        ? {}
        : { resolution: resolutionDocument(entry.extension.resolution) }),
      attestedBy: [...entry.attestedBy],
      official: entry.official,
      ...(entry.packageVersionInRange === undefined
        ? {}
        : { packageVersionInRange: entry.packageVersionInRange }),
    })),
  })),
  count: result.packages.length,
  candidateCount: result.packages.reduce((total, pkg) => total + pkg.extensions.length, 0),
  diagnostics: result.diagnostics,
  coverage: result.coverage,
  totalDetected: result.totalDetected,
  registryAvailable: result.registryAvailable,
});

/**
 * Human-readable name of a detected package, without its purl encoding.
 */
export const detectedPackageName = (pkg: DiscoverPackageResult): string => {
  const parts = pkg.detectedPackage;
  const qualified = parts.namespace === undefined ? parts.name : `${parts.namespace}/${parts.name}`;
  return parts.version === undefined ? qualified : `${qualified}@${parts.version}`;
};

/**
 * Match locally detected dependencies to published extensions. A local inspection failure
 * fails the query. Check `registryAvailable` before interpreting an empty match set.
 *
 * @example
 * ```ts
 * import { DiscoverExtensions } from "@agentxm/workspace-features/discovery"
 * const matches = DiscoverExtensions.query({ projectDir: "/work/project" })
 * ```
 */
export const DiscoverExtensions = {
  query: Effect.fn("DiscoverExtensions.query")(function* (request: DiscoverExtensionsRequest) {
    const factory = yield* RegistryClientFactory;
    const result = yield* discover(request.projectDir, factory, request.community).pipe(
      Effect.catchTag("InvalidCommunityRequest", (cause: InvalidCommunityRequest) =>
        Effect.fail(
          new DependencyDiscoveryFailed({ category: "usage", detail: cause.detail, cause }),
        ),
      ),
      Effect.catchTag("PlatformError", (cause) =>
        Effect.fail(
          new DependencyDiscoveryFailed({
            category: "internal",
            detail: "Cannot inspect local dependency locations",
            cause,
          }),
        ),
      ),
    );
    const { directory } = request;
    const packages =
      directory === undefined
        ? result.packages
        : result.packages.map((pkg) => ({
            ...pkg,
            extensions: pkg.extensions.map((entry) => ({
              ...entry,
              previews: entry.previews.map((argv) => [...argv, "--directory", directory]),
            })),
          }));
    return {
      document: toDocument({ ...result, packages }),
      packages,
      registryAvailable: result.registryAvailable,
    } satisfies DiscoverExtensionsResult;
  }),
};
