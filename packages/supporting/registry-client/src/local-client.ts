/**
 * Local filesystem-backed registry client.
 *
 * All operations read/write files relative to a registry root using the
 * layout: `<root>/extensions/@<owner>/<type>/<name>/`.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import { createHash } from "node:crypto";
import { RegistryAuthorityContext } from "./registry-transport.js";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import { RegistryOperationFailed, type RegistryClientFailure } from "./errors.js";
import { makeAccessibleContent } from "./accessible-content.js";
import { readBufferedArchive } from "./archive-limits.js";
import { VerifiedArchive } from "./verified-archive.js";
import type {
  AccessibleContent,
  RegistryClient,
  GetExtensionPackageArgs,
  GetExtensionsByOwnerArgs,
  GetExtensionIndexArgs,
  GetExactExtensionVersionArgs,
  ValidateExtensionAccessArgs,
  GetExtensionVisibilityArgs,
  PublishExtensionArgs,
  UpdateExtensionVisibilityArgs,
  ExtensionExistsArgs,
  PreviewExtensionPublishesArgs,
  DiscoverPackagesArgs,
} from "./client.js";
import {
  ExtensionFqnSchema,
  type ExtensionType,
  type ExtensionVisibility,
} from "@agentxm/extension-model/unstable/extensions";
import {
  isExtensionTypePlural,
  parseExtensionFqnParts,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions/common";
import {
  AGENTXM_REGISTRY_URL,
  type AgentExtensionRecommendation,
  type AgentExtensionSource,
} from "@agentxm/extension-model/unstable/recommendations/agent-extensions";
import { isNotFound, writeFileAtomic } from "@agentxm/host-primitives";
import { withLocalPublicationLock } from "./local-publication-lock.js";
import {
  packagesToPackageUrlParts,
  ExtensionIndexSchema,
  type ExtensionIndex,
  type VersionEntry,
} from "@agentxm/registry-protocol/unstable/registry/schema";
import type { DiscoverPackagesResponse, DiscoveryExtensionResult } from "./discovery-response.js";
import { purlMatch } from "./purl-match.js";
import {
  PackageUrlSchema,
  type PackageUrlParts,
} from "@agentxm/extension-model/unstable/packaging/package-url";
import { extensionDir, extensionLifecycleWarnings } from "./utils.js";
import {
  pageScopeResults,
  registryManifestFromIndex,
  type IndexedManifest,
} from "./registry-manifest.js";
import { resolveVersionEntry } from "@agentxm/extension-model/unstable/version-constraints/version-selection";
import type {
  PublishVisibility,
  VisibilityEvaluation,
  VisibilityFinding,
} from "@agentxm/registry-protocol/unstable/publish";
import {
  PUBLICATION_SET_CONTRACT,
  formatPackDependencyFinding,
  preparePublicationSet,
  type PublicationCandidateDecision,
  type PublicationDescriptor,
  type PublicationPackResult,
} from "@agentxm/registry-protocol/unstable/registry/publication-set";

import {
  evaluatePackDependencies,
  type PackPublicationCandidate,
  type PackDependencySnapshot,
} from "@agentxm/extension-model/unstable/packs/dependency-policy";

/** A publish target version already exists: a conflict naming the version. */
const publishConflict = (args: { readonly version?: string; readonly cause?: unknown }) =>
  new RegistryOperationFailed({
    category: "conflict",
    detail:
      args.version === undefined
        ? "Version already exists."
        : `Version ${args.version} already exists.`,
    suggestions: [{ description: "Bump the version in your manifest." }],
    ...(args.cause === undefined ? {} : { cause: args.cause }),
  });

/** The registry rejected a publish: a validation failure carrying guidance. */
const registryPublishRejected = (args: {
  readonly message: string;
  readonly suggestions?: ReadonlyArray<SuggestedAction>;
  readonly cause?: unknown;
}) =>
  new RegistryOperationFailed({
    category: "validation",
    detail: args.message,
    suggestions: args.suggestions ?? [
      { description: "Check the extension package and try again." },
    ],
    ...(args.cause === undefined ? {} : { cause: args.cause }),
  });

const decodeExtensionIndexFromJsonString = Schema.decodeUnknownEffect(
  Schema.fromJsonString(ExtensionIndexSchema),
);
const encodeExtensionIndexToJsonString = Schema.encodeSync(
  Schema.fromJsonString(ExtensionIndexSchema),
);
const encodePackageUrl = Schema.encodeSync(PackageUrlSchema);
/** The fresh index owns the visibility decision. One client retains only its last revision input. */
const makeVisibilityRevision = () => {
  let last: { input: string; revision: string } | undefined;
  return (index: ExtensionIndex): string => {
    const input = JSON.stringify({
      owner: index.owner,
      type: index.type,
      name: index.name,
      visibility: index.visibility ?? "public",
    });
    if (last?.input === input) return last.revision;
    const revision = `local-${createHash("sha256").update(input).digest("hex")}`;
    last = { input, revision };
    return revision;
  };
};

type ResolvedVisibilityEvaluation = Omit<VisibilityEvaluation, "resolved"> & {
  readonly resolved: PublishVisibility;
};

const evaluateLocalPublishVisibility = (
  revisionOf: (index: ExtensionIndex) => string,
  args: {
    readonly target: {
      readonly owner: string;
      readonly type: ExtensionType;
      readonly name: string;
    };
    readonly index: ExtensionIndex | undefined;
    readonly input: PublicationDescriptor["visibility"];
  },
): ResolvedVisibilityEvaluation => {
  const target = Schema.decodeUnknownSync(ExtensionFqnSchema)(
    `${args.target.owner}/${toExtensionTypePlural(args.target.type)}/${args.target.name}`,
  );
  const conflict: ReadonlyArray<VisibilityFinding> =
    args.input.intent !== null &&
    args.input.request !== null &&
    args.input.intent.value !== args.input.request
      ? [
          {
            code: "visibility/intent-conflict",
            severity: "error",
            message: `Requested visibility '${args.input.request}' conflicts with repository intent '${args.input.intent.value}'.`,
          },
        ]
      : [];
  if (args.index === undefined) {
    const resolved: PublishVisibility =
      args.input.intent !== null
        ? {
            value: args.input.intent.value,
            disposition: "establish",
            source: args.input.intent.source,
          }
        : args.input.request !== null
          ? { value: args.input.request, disposition: "establish", source: "explicit" }
          : { value: "public", disposition: "establish", source: "platform" };
    return {
      target,
      intent: args.input.intent,
      request: args.input.request,
      resolved,
      actual: null,
      comparison: "not-established",
      findings: conflict,
    };
  }

  const actual: ExtensionVisibility = args.index.visibility ?? "public";
  const drift: ReadonlyArray<VisibilityFinding> =
    args.input.intent !== null && args.input.intent.value !== actual
      ? [
          {
            code: "visibility/drift",
            severity: "error",
            message: `Repository intent '${args.input.intent.value}' does not match Registry visibility '${actual}'.`,
          },
        ]
      : [];
  return {
    target,
    intent: args.input.intent,
    request: args.input.request,
    resolved: { value: actual, disposition: "preserve", source: "existing" },
    actual: { value: actual, revision: revisionOf(args.index) },
    comparison:
      args.input.intent === null
        ? "unconfigured"
        : args.input.intent.value === actual
          ? "match"
          : "drift",
    findings: [...conflict, ...drift],
  };
};

const resolveLocalUploadVisibility = (
  index: ExtensionIndex | undefined,
  visibility: PublishVisibility | undefined,
): PublishVisibility =>
  index === undefined
    ? (visibility ?? { value: "public", disposition: "establish", source: "platform" })
    : { value: index.visibility ?? "public", disposition: "preserve", source: "existing" };

const makeLocalPublishCondition = (
  directory: string,
  gate: "preview" | "upload",
  args: {
    readonly target: {
      readonly owner: string;
      readonly type: ExtensionType;
      readonly name: string;
      readonly version: string;
    };
    readonly visibility: PublishVisibility;
    readonly targetVersionExists: boolean;
  },
) =>
  Effect.sync(
    () =>
      `"pv1-${createHash("sha256")
        .update(
          JSON.stringify({
            target: args.target,
            visibility: args.visibility,
            targetVersionExists: args.targetVersionExists,
          }),
        )
        .digest("hex")}"`,
  ).pipe(
    Effect.withSpan("LocalRegistry.publishCondition", {
      attributes: { "axm.registry.entry": directory, "axm.registry.gate": gate },
    }),
  );

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const registryPathExists = (
  fs: FileSystem.FileSystem,
  filePath: string,
): Effect.Effect<boolean, RegistryClientFailure> =>
  // FileSystem.exists already distinguishes NotFound from other platform failures.
  fs.exists(filePath).pipe(
    Effect.mapError(
      (cause) =>
        new RegistryOperationFailed({
          category: "internal",
          detail: `Failed to inspect registry path: ${filePath}`,
          cause,
        }),
    ),
  );

const readRegistryDirectory = (
  fs: FileSystem.FileSystem,
  directory: string,
): Effect.Effect<ReadonlyArray<string>, RegistryClientFailure> =>
  fs.readDirectory(directory).pipe(
    Effect.catchIf(isNotFound, () => Effect.succeed([])),
    Effect.mapError(
      (cause) =>
        new RegistryOperationFailed({
          category: "internal",
          detail: `Failed to read registry directory: ${directory}`,
          cause,
        }),
    ),
  );

const readExtensionIndex = Effect.fnUntraced(function* (
  fs: FileSystem.FileSystem,
  idxPath: string,
): Effect.fn.Return<ExtensionIndex, RegistryClientFailure> {
  const content = yield* fs.readFileString(idxPath).pipe(
    Effect.mapError(
      (e) =>
        new RegistryOperationFailed({
          category: "internal",
          detail: `Failed to read index: ${idxPath}`,
          cause: e,
        }),
    ),
  );
  return yield* decodeExtensionIndexFromJsonString(content).pipe(
    Effect.mapError(
      (e) =>
        new RegistryOperationFailed({
          category: "internal",
          detail: `Invalid index schema: ${idxPath}`,
          cause: e,
        }),
    ),
  );
});

/**
 * Process a single name directory within a registry owner/type directory.
 * Reads the index.json, validates it, and selects a matching version.
 * Returns the selected manifest with the index read for it, or None.
 */
const processNameDir = Effect.fnUntraced(function* (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  typeDir: string,
  nameDir: string,
  versionRange: Option.Option<string>,
): Effect.fn.Return<Option.Option<IndexedManifest>, RegistryClientFailure> {
  const dir = path.join(typeDir, nameDir);
  const idxPath = path.join(dir, "index.json");
  const idxExists = yield* registryPathExists(fs, idxPath);
  if (!idxExists) return Option.none();

  const index = yield* readExtensionIndex(fs, idxPath);
  return Option.map(registryManifestFromIndex(index, versionRange), (manifest) => ({
    index,
    manifest,
  }));
});

const packageIdentity = (parts: PackageUrlParts): PackageUrlParts => ({
  type: parts.type,
  name: parts.name,
  ...(parts.namespace === undefined ? {} : { namespace: parts.namespace }),
  ...(parts.qualifiers === undefined ? {} : { qualifiers: parts.qualifiers }),
  ...(parts.subpath === undefined ? {} : { subpath: parts.subpath }),
});

const extensionDeclarationToDiscoveryRef = (value: AgentExtensionRecommendation) => {
  const parts = parseExtensionFqnParts(value.ref);
  if (parts === undefined) {
    return undefined;
  }

  const source = value.source ?? { type: "registry" as const, url: new URL(AGENTXM_REGISTRY_URL) };
  return {
    ref: `${parts.owner}/${toExtensionTypePlural(parts.type)}/${parts.name}`,
    source,
    ...(value.versionRange === undefined ? {} : { versionRange: value.versionRange }),
  };
};

const indexToExtensionResult = (
  index: ExtensionIndex,
  release: VersionEntry,
  source: AgentExtensionSource,
  attestedBy: ReadonlyArray<"package" | "extension">,
  official: boolean,
): DiscoveryExtensionResult => {
  const common = {
    ref: `${index.owner}/${toExtensionTypePlural(index.type)}/${index.name}`,
    resolved: true,
    attestedBy,
    packageVersionInRange: true,
  };
  switch (source.type) {
    case "registry":
      return {
        ...common,
        source,
        extension: {
          type: index.type,
          name: index.name,
          owner: index.owner,
          resolution: { type: "registry", version: release.version },
        },
        official,
      };
    case "git":
      return {
        ...common,
        source,
        extension: {
          type: index.type,
          name: index.name,
          owner: index.owner,
          resolution: source,
        },
        official: false,
      };
    case "path":
      return {
        ...common,
        source,
        extension: {
          type: index.type,
          name: index.name,
          owner: index.owner,
          resolution: source,
        },
        official: false,
      };
  }
};

const unresolvedExtensionResult = (
  ref: string,
  source: AgentExtensionSource,
): DiscoveryExtensionResult => {
  switch (source.type) {
    case "registry":
      return {
        ref,
        source,
        resolved: false,
        attestedBy: ["package"],
        official: false,
        packageVersionInRange: true,
      };
    case "git":
      return {
        ref,
        source,
        resolved: false,
        attestedBy: ["package"],
        official: false,
        packageVersionInRange: true,
      };
    case "path":
      return {
        ref,
        source,
        resolved: false,
        attestedBy: ["package"],
        official: false,
        packageVersionInRange: true,
      };
  }
};

// Preserve the existing twenty-read policy, applied once per enumeration phase.
// Nested traversals multiply that allowance; each phase below completes before
// the next begins, and each candidate performs its filesystem reads serially.
const LOCAL_ENUMERATION_CONCURRENCY = 20;

/** Scan all extension indexes in owner/type/name order with one admission bound. */
const scanAllExtensions = Effect.fnUntraced(function* (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  extensionsRoot: string,
): Effect.fn.Return<ReadonlyArray<ExtensionIndex>, RegistryClientFailure> {
  const ownerDirs = yield* readRegistryDirectory(fs, extensionsRoot);

  const typePaths = yield* Effect.forEach(
    ownerDirs.filter((d) => d.startsWith("@")),
    (ownerDir) =>
      Effect.gen(function* () {
        const ownerPath = path.join(extensionsRoot, ownerDir);
        const typeDirs = yield* readRegistryDirectory(fs, ownerPath);
        return typeDirs
          .filter((typeDir) => isExtensionTypePlural(typeDir))
          .map((typeDir) => path.join(ownerPath, typeDir));
      }),
    { concurrency: LOCAL_ENUMERATION_CONCURRENCY },
  ).pipe(Effect.map(Array.flatten));

  const indexPaths = yield* Effect.forEach(
    typePaths,
    (typePath) =>
      readRegistryDirectory(fs, typePath).pipe(
        Effect.map((names) => names.map((name) => path.join(typePath, name, "index.json"))),
      ),
    { concurrency: LOCAL_ENUMERATION_CONCURRENCY },
  ).pipe(Effect.map(Array.flatten));

  return yield* Effect.forEach(
    indexPaths,
    (idxPath) =>
      Effect.gen(function* () {
        const exists = yield* registryPathExists(fs, idxPath);
        if (!exists) return Option.none<ExtensionIndex>();
        const index = yield* readExtensionIndex(fs, idxPath);
        return index.versions.length === 0 ? Option.none() : Option.some(index);
      }),
    { concurrency: LOCAL_ENUMERATION_CONCURRENCY },
  ).pipe(Effect.map(Array.getSomes));
});

// -----------------------------------------------------------------------------
// Local Registry Client
// -----------------------------------------------------------------------------

/**
 * Creates a local filesystem-backed registry client.
 *
 * All operations read/write files relative to `registryRoot` using the
 * registry layout: `<root>/extensions/@<owner>/<type>/<name>/`.
 *
 * @param registryRoot - Absolute path to the registry root directory
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface LocalRegistryClientOptions {
  /**
   * How a publication preview obtains one entry's index: either an answer the
   * caller already holds for this entry, or `read`, the client's own read of
   * the entry's index.json. Omitted, the preview always reads.
   */
  readonly previewIndex?: (
    entry: GetExtensionIndexArgs,
    read: Effect.Effect<Option.Option<ExtensionIndex>, RegistryClientFailure>,
  ) => Effect.Effect<Option.Option<ExtensionIndex>, RegistryClientFailure>;
}

export const createLocalRegistryClient = (
  registryRoot: string,
  fs: FileSystem.FileSystem,
  path: Path.Path,
  options: LocalRegistryClientOptions = {},
): RegistryClient => {
  const localVisibilityRevision = makeVisibilityRevision();
  const previewIndex = (entry: GetExtensionIndexArgs) => {
    const indexPath = path.join(
      extensionDir(registryRoot, entry.owner, entry.type, entry.name, path.join),
      "index.json",
    );
    const read = Effect.gen(function* () {
      const exists = yield* registryPathExists(fs, indexPath);
      return exists ? Option.some(yield* readExtensionIndex(fs, indexPath)) : Option.none();
    });
    return (options.previewIndex === undefined ? read : options.previewIndex(entry, read)).pipe(
      Effect.map(Option.getOrUndefined),
    );
  };

  /**
   * Admit one exact identity against the current local Registry: the index
   * still binds the accepted publisher and integrity, and the archive on disk
   * hashes to that integrity. Returns the evidence for the bytes it read.
   */
  const admitLocalArchive = Effect.fn("LocalRegistry.admitArchive")(function* (
    args: ValidateExtensionAccessArgs,
  ): Effect.fn.Return<VerifiedArchive, RegistryClientFailure> {
    const dir = extensionDir(registryRoot, args.owner, args.type, args.name, path.join);
    const index = yield* readExtensionIndex(fs, path.join(dir, "index.json"));
    const version = index.versions.find((entry) => entry.version === args.exact.version);
    if (
      index.publisherBindingId !== args.exact.publisherBindingId ||
      version?.integrity !== args.exact.integrity
    ) {
      return yield* new RegistryOperationFailed({
        category: "conflict",
        detail: "Local Registry no longer matches the accepted publisher and archive identity.",
      });
    }
    const archive = yield* readBufferedArchive(
      fs,
      path.join(dir, `${args.exact.version}.zip`),
    ).pipe(
      Effect.mapError(
        (cause) =>
          new RegistryOperationFailed({
            category: "not_found",
            detail: "Accepted local Registry archive is unavailable.",
            cause,
          }),
      ),
    );
    const verified = yield* VerifiedArchive.check(archive, args.exact.integrity);
    if (Option.isNone(verified)) {
      return yield* new RegistryOperationFailed({
        category: "conflict",
        detail: "Local Registry archive integrity no longer matches the accepted identity.",
      });
    }
    return verified.value;
  });

  const lifecycleWarnings = (exact: ValidateExtensionAccessArgs["exact"]) =>
    exact.lifecycleWarnings === undefined || exact.lifecycleWarnings.length === 0
      ? {}
      : { warnings: exact.lifecycleWarnings };

  /**
   * Content-callback reader: reached only through `makeAccessibleContent`, so
   * every request names an admitted exact identity. It reads the archive again
   * because callback work may run after admission, and refuses bytes that no
   * longer match the admitted integrity.
   */
  const readAdmittedArchive: AccessibleContent["read"] = Effect.fn(
    "LocalRegistry.readAdmittedArchive",
  )(function* (args) {
    const dir = extensionDir(registryRoot, args.owner, args.type, args.name, path.join);
    const archivePath = path.join(dir, `${args.exact.version}.zip`);

    const exists = yield* registryPathExists(fs, archivePath);
    if (!exists) {
      return yield* new RegistryOperationFailed({
        category: "internal",
        detail: `Archive not found: ${archivePath}`,
      });
    }

    const archive = yield* readBufferedArchive(fs, archivePath).pipe(
      Effect.mapError((e) =>
        e instanceof RegistryOperationFailed
          ? e
          : new RegistryOperationFailed({
              category: "internal",
              detail: `Failed to read archive: ${archivePath}`,
              cause: e,
            }),
      ),
    );
    const verified = yield* VerifiedArchive.check(archive, args.exact.integrity);
    if (Option.isNone(verified)) {
      return yield* new RegistryOperationFailed({
        category: "conflict",
        detail: "Local Registry archive integrity changed after content admission.",
      });
    }
    return {
      archive: verified.value.bytes,
      verified: verified.value,
      ...lifecycleWarnings(args.exact),
    };
  });

  const client: Omit<RegistryClient, "withAccessibleContent" | "getExtensionPackage"> = {
    previewExtensionPublishes: Effect.fnUntraced(function* (args: PreviewExtensionPublishesArgs) {
      const publication = yield* Effect.try({
        try: () => preparePublicationSet(args.candidates),
        catch: (cause) =>
          new RegistryOperationFailed({
            category: "validation",
            detail: "The publication set is invalid.",
            cause,
          }),
      });
      const descriptors = publication.descriptors;
      const candidates = yield* Effect.forEach(
        descriptors,
        (descriptor): Effect.Effect<PublicationCandidateDecision, RegistryClientFailure> => {
          const target = descriptor.target;
          return Effect.gen(function* () {
            const index = yield* previewIndex({
              owner: target.owner,
              type: target.type,
              name: target.name,
            });
            const visibility = evaluateLocalPublishVisibility(localVisibilityRevision, {
              target,
              index,
              input: descriptor.visibility,
            });
            return {
              kind: "resolved",
              target,
              participation: descriptor.participation,
              visibility,
              ...(descriptor.participation === "verified-existing"
                ? {}
                : {
                    condition: yield* makeLocalPublishCondition(
                      extensionDir(registryRoot, target.owner, target.type, target.name, path.join),
                      "preview",
                      {
                        target,
                        visibility: visibility.resolved,
                        targetVersionExists:
                          index?.versions.some((entry) => entry.version === target.version) ??
                          false,
                      },
                    ),
                  }),
            } satisfies PublicationCandidateDecision;
          });
        },
      );
      const candidateByTarget = new Map(
        candidates.map((candidate) => [
          `${candidate.target.owner}\u0000${candidate.target.type}\u0000${candidate.target.name}`,
          candidate,
        ]),
      );
      const packDescriptors = descriptors.filter(
        (descriptor) => descriptor.target.type === "pack" && descriptor.participation === "publish",
      );
      const dependencyDescriptors = packDescriptors.flatMap(
        (descriptor) => descriptor.pack?.dependencies ?? [],
      );
      const snapshots = yield* Effect.forEach(
        dependencyDescriptors,
        (dependency): Effect.Effect<PackDependencySnapshot, RegistryClientFailure> =>
          Effect.gen(function* () {
            const index = yield* previewIndex({
              owner: dependency.owner,
              type: dependency.type,
              name: dependency.name,
            });
            return {
              target: { owner: dependency.owner, type: dependency.type, name: dependency.name },
              exists: index !== undefined,
              visibility: index?.visibility ?? (index === undefined ? null : "public"),
              lifecycleState: index === undefined ? null : "active",
              deprecation: index?.deprecation ?? null,
              versions:
                index?.versions.map((version) => ({
                  version: version.version,
                  status: "available",
                  yanked: false,
                  purged: false,
                })) ?? [],
            };
          }),
      );
      const prospectiveCandidates: ReadonlyArray<PackPublicationCandidate> = descriptors.map(
        (descriptor) => {
          const result = candidateByTarget.get(
            `${descriptor.target.owner}\u0000${descriptor.target.type}\u0000${descriptor.target.name}`,
          );
          return result?.kind === "resolved"
            ? {
                target: descriptor.target,
                kind: "resolved",
                participation: descriptor.participation,
                visibility: result.visibility.resolved?.value ?? null,
              }
            : { target: descriptor.target, kind: "unavailable" };
        },
      );
      const packs: ReadonlyArray<PublicationPackResult> = packDescriptors.map((descriptor) => {
        const packCandidate = candidateByTarget.get(
          `${descriptor.target.owner}\u0000${descriptor.target.type}\u0000${descriptor.target.name}`,
        );
        const evaluated = evaluatePackDependencies({
          packVisibility:
            packCandidate?.kind === "resolved" && packCandidate.visibility.resolved !== null
              ? packCandidate.visibility.resolved.value
              : "public",
          dependencies: descriptor.pack?.dependencies ?? [],
          snapshots,
          candidates: prospectiveCandidates,
        });
        const blocked = evaluated.findings.some((finding) => finding.severity === "error");
        return {
          target: descriptor.target,
          status: blocked ? "blocked" : "admitted",
          findings: evaluated.findings.map(formatPackDependencyFinding),
          resolutions: blocked ? [] : evaluated.resolutions,
        };
      });
      const status =
        candidates.some((candidate) =>
          candidate.visibility.findings.some((finding) => finding.severity === "error"),
        ) || packs.some((pack) => pack.status === "blocked")
          ? "blocked"
          : "admitted";
      const boundCandidates = candidates.map((candidate) =>
        status === "blocked" && candidate.kind === "resolved"
          ? {
              kind: candidate.kind,
              target: candidate.target,
              participation: candidate.participation,
              visibility: candidate.visibility,
            }
          : candidate,
      );
      return publication.bind({
        contract: PUBLICATION_SET_CONTRACT,
        status,
        candidates: boundCandidates,
        packs,
      });
    }),
    getExtensionsByScope: Effect.fnUntraced(function* (args: GetExtensionsByOwnerArgs) {
      if (args.owner === "*") {
        const extensionsDir = path.join(registryRoot, "extensions");
        const indexes = yield* scanAllExtensions(fs, path, extensionsDir);
        const indexed = Array.getSomes(
          indexes
            .filter((index) => args.types.length === 0 || args.types.includes(index.type))
            .filter((index) => args.names.length === 0 || args.names.includes(index.name))
            .map((index) =>
              Option.map(registryManifestFromIndex(index, Option.none()), (manifest) => ({
                index,
                manifest,
              })),
            ),
        );
        return pageScopeResults(indexed, args.offset, args.limit);
      }

      const requestedTypes: ReadonlyArray<ExtensionType> =
        args.types.length === 0 ? ["skill", "mcp-server", "pack"] : args.types;
      // Observe each type directory once, even when names or requested types repeat.
      const directories = yield* Effect.forEach(
        Array.dedupe(requestedTypes),
        (type) => {
          const directory = path.join(
            registryRoot,
            "extensions",
            args.owner,
            toExtensionTypePlural(type),
          );
          return readRegistryDirectory(fs, directory).pipe(
            Effect.map((names) => ({ type, directory, names })),
          );
        },
        { concurrency: LOCAL_ENUMERATION_CONCURRENCY },
      );
      // Preserve name-major, requested-type, then filesystem order, including
      // repeated selectors. Completion order must not affect pagination or total.
      const candidates = (args.names.length === 0 ? [""] : args.names).flatMap((name) =>
        requestedTypes.flatMap((type) => {
          const observed = directories.find((entry) => entry.type === type);
          if (observed === undefined) return [];
          return observed.names
            .filter((entry) => name === "" || entry === name)
            .map((entry) => ({ directory: observed.directory, name: entry }));
        }),
      );
      const all = yield* Effect.forEach(
        candidates,
        ({ directory, name }) => processNameDir(fs, path, directory, name, Option.none()),
        { concurrency: LOCAL_ENUMERATION_CONCURRENCY },
      ).pipe(Effect.map(Array.getSomes));

      return pageScopeResults(all, args.offset, args.limit);
    }),

    ownerExists: Effect.fnUntraced(function* (owner: Parameters<RegistryClient["ownerExists"]>[0]) {
      const scopeDir = path.join(registryRoot, "extensions", owner);
      const exists = yield* registryPathExists(fs, scopeDir);
      return { exists };
    }),

    selectMany: (identities) =>
      Effect.forEach(identities, (identity) => Effect.result(client.getExtensionIndex(identity))),

    getExtensionIndex: Effect.fnUntraced(function* (args: GetExtensionIndexArgs) {
      const dir = extensionDir(registryRoot, args.owner, args.type, args.name, path.join);
      const idxPath = path.join(dir, "index.json");
      const exists = yield* registryPathExists(fs, idxPath);
      if (!exists) {
        return Option.none<ExtensionIndex>();
      }

      return Option.some(yield* readExtensionIndex(fs, idxPath));
    }),

    getExactExtensionVersion: Effect.fnUntraced(function* (args: GetExactExtensionVersionArgs) {
      const dir = extensionDir(registryRoot, args.owner, args.type, args.name, path.join);
      const idxPath = path.join(dir, "index.json");
      const exists = yield* registryPathExists(fs, idxPath);
      if (!exists) return Option.none();
      const index = yield* readExtensionIndex(fs, idxPath);
      const version = index.versions.find((entry) => entry.version === args.version);
      return version === undefined
        ? Option.none()
        : Option.some({
            owner: args.owner,
            type: args.type,
            name: args.name,
            version: args.version,
            integrity: version.integrity,
          });
    }),

    validateExtensionAccessBatch: (items: ReadonlyArray<ValidateExtensionAccessArgs>) =>
      // Admission keeps no bytes; each item is read, checked and released in order.
      Effect.forEach(items, (args) => admitLocalArchive(args).pipe(Effect.asVoid, Effect.result)),

    publishExtension: Effect.fnUntraced(function* (args: PublishExtensionArgs) {
      const owner = args.owner;
      const dir = extensionDir(registryRoot, owner, args.type, args.name, path.join);

      // Ensure directory exists
      yield* fs.makeDirectory(dir, { recursive: true }).pipe(
        Effect.mapError((e) =>
          registryPublishRejected({
            message: `Registry directory could not be created: ${dir}`,
            cause: e,
          }),
        ),
      );

      const indexPath = path.join(dir, "index.json");
      const archivePath = path.join(dir, `${args.version}.zip`);
      const lockPath = path.join(dir, ".publish.lock");

      return yield* withLocalPublicationLock(
        fs,
        path,
        lockPath,
        Effect.gen(function* () {
          const indexExists = yield* registryPathExists(fs, indexPath);
          const currentIndex = indexExists
            ? yield* fs.readFileString(indexPath).pipe(
                Effect.flatMap(decodeExtensionIndexFromJsonString),
                Effect.mapError(
                  (cause) =>
                    new RegistryOperationFailed({
                      category: "internal",
                      detail: "Registry index schema is invalid",
                      cause,
                    }),
                ),
              )
            : undefined;
          const resolvedVisibility = resolveLocalUploadVisibility(currentIndex, args.visibility);
          if (args.condition !== undefined) {
            const currentCondition = yield* makeLocalPublishCondition(dir, "upload", {
              target: {
                owner: args.owner,
                type: args.type,
                name: args.name,
                version: args.version,
              },
              visibility: resolvedVisibility,
              targetVersionExists:
                currentIndex?.versions.some((entry) => entry.version === args.version) ?? false,
            });
            if (args.condition !== currentCondition) {
              return yield* new RegistryOperationFailed({
                category: "conflict",
                detail: "Publish precondition changed; preview again before publishing.",
              });
            }
          }
          const nextIndex = indexExists
            ? yield* Effect.gen(function* () {
                if (currentIndex === undefined) {
                  return yield* new RegistryOperationFailed({
                    category: "internal",
                    detail: "Registry index disappeared during publication.",
                  });
                }
                if (args.condition === undefined && args.visibility !== undefined) {
                  return yield* new RegistryOperationFailed({
                    category: "conflict",
                    detail: "Initial visibility is only valid when creating an extension.",
                  });
                }
                if (currentIndex.versions.some((version) => version.version === args.version)) {
                  return yield* publishConflict({ version: args.version });
                }
                return {
                  ...currentIndex,
                  versions: [args.metadata, ...currentIndex.versions],
                } satisfies ExtensionIndex;
              })
            : ({
                name: args.name,
                owner,
                type: args.type,
                publisherBindingId: `hbnd_local_${globalThis.crypto.randomUUID()}`,
                visibility: resolvedVisibility.value,
                archival: null,
                deprecation: null,
                versions: [args.metadata],
              } satisfies ExtensionIndex);

          yield* writeFileAtomic(fs, {
            targetPath: archivePath,
            content: args.archive,
            // Borrowed for this call only; see `PublishExtensionArgs.archive`.
            contentOwnership: "transferred",
            removeTargetBeforeRename: true,
            mapError: (failure) =>
              failure.step === "rename"
                ? registryPublishRejected({
                    message: `Registry archive could not be committed: ${archivePath}`,
                    cause: failure.cause,
                  })
                : registryPublishRejected({
                    message: `Registry archive temp file could not be written: ${failure.tempPath}`,
                    cause: failure.cause,
                  }),
          });

          yield* writeFileAtomic(fs, {
            targetPath: indexPath,
            content: `${encodeExtensionIndexToJsonString(nextIndex)}\n`,
            mapError: (failure) =>
              failure.step === "rename"
                ? registryPublishRejected({
                    message: `Registry index could not be committed: ${indexPath}`,
                    cause: failure.cause,
                  })
                : registryPublishRejected({
                    message: `Registry index temp file could not be written: ${failure.tempPath}`,
                    cause: failure.cause,
                  }),
          });

          return {
            published: true,
            owner: args.owner,
            type: args.type,
            name: args.name,
            version: args.version,
            integrity: args.metadata.integrity,
            visibility: resolvedVisibility,
            warnings: [],
          } as const;
        }),
      );
    }),

    getExtensionVisibility: Effect.fnUntraced(function* (args: GetExtensionVisibilityArgs) {
      const dir = extensionDir(registryRoot, args.owner, args.type, args.name, path.join);
      const index = yield* readExtensionIndex(fs, path.join(dir, "index.json"));
      return evaluateLocalPublishVisibility(localVisibilityRevision, {
        target: { owner: args.owner, type: args.type, name: args.name },
        index,
        input: { intent: args.intent, request: null },
      });
    }),

    updateExtensionVisibility: Effect.fnUntraced(function* (args: UpdateExtensionVisibilityArgs) {
      const target = parseExtensionFqnParts(args.target);
      if (target === undefined) {
        return yield* new RegistryOperationFailed({
          category: "validation",
          detail: `Invalid extension target: ${args.target}`,
        });
      }
      const dir = extensionDir(registryRoot, target.owner, target.type, target.name, path.join);
      const indexPath = path.join(dir, "index.json");
      const content = yield* fs.readFileString(indexPath).pipe(
        Effect.mapError(
          (cause) =>
            new RegistryOperationFailed({
              category: "not_found",
              detail: `Extension index not found: ${indexPath}`,
              cause,
            }),
        ),
      );
      const index = yield* decodeExtensionIndexFromJsonString(content).pipe(
        Effect.mapError(
          (cause) =>
            new RegistryOperationFailed({
              category: "validation",
              detail: "Registry index schema is invalid",
              cause,
            }),
        ),
      );
      const revision = localVisibilityRevision(index);
      if (revision !== args.revision) {
        return yield* new RegistryOperationFailed({
          category: "conflict",
          detail: "Extension visibility changed; read the current revision and retry.",
        });
      }
      const before = index.visibility ?? "public";
      if (before === args.visibility) {
        return {
          target: args.target,
          before,
          after: before,
          authority: args.authority,
          result: "already-satisfied",
          revision,
        };
      }
      yield* fs
        .writeFileString(
          indexPath,
          `${encodeExtensionIndexToJsonString({ ...index, visibility: args.visibility })}\n`,
        )
        .pipe(
          Effect.mapError(
            (cause) =>
              new RegistryOperationFailed({
                category: "internal",
                detail: `Registry index could not be written: ${indexPath}`,
                cause,
              }),
          ),
        );
      const updated = { ...index, visibility: args.visibility };
      return {
        target: args.target,
        before,
        after: args.visibility,
        authority: args.authority,
        result: "changed",
        revision: localVisibilityRevision(updated),
      };
    }),

    extensionExists: Effect.fnUntraced(function* (args: ExtensionExistsArgs) {
      const owner = args.owner;
      const dir = extensionDir(registryRoot, owner, args.type, args.name, path.join);
      const indexPath = path.join(dir, "index.json");
      const exists = yield* registryPathExists(fs, indexPath);
      return { exists };
    }),

    discoverPackages: Effect.fnUntraced(function* (args: DiscoverPackagesArgs) {
      const extensionsRoot = path.join(registryRoot, "extensions");
      const rootExists = yield* registryPathExists(fs, extensionsRoot);
      if (!rootExists) {
        return { results: [] } satisfies DiscoverPackagesResponse;
      }

      // Scan all extensions and read their index.json
      const allExtensions = yield* scanAllExtensions(fs, path, extensionsRoot);

      // Both attestations must describe the same selectable release. Resolve
      // each request once for this index snapshot, including empty selections.
      const catalog = allExtensions.map((index) => {
        const selections = new Map<string | undefined, VersionEntry | undefined>();
        return {
          index,
          ref: `${index.owner}/${toExtensionTypePlural(index.type)}/${index.name}`,
          select: (range: string | undefined) => {
            if (!selections.has(range))
              selections.set(
                range,
                Option.getOrUndefined(
                  resolveVersionEntry(index.versions, Option.fromUndefinedOr(range)),
                ),
              );
            return selections.get(range);
          },
        };
      });

      const results = args.packages.map((pkg) => {
        const purl = encodePackageUrl(packageIdentity(pkg.purl));
        const entries = new Map<string, DiscoveryExtensionResult>();
        const declarations = new Map(
          pkg.declaredExtensions.flatMap((spec) => {
            const declared = extensionDeclarationToDiscoveryRef(spec);
            if (declared === undefined) return [];
            entries.set(declared.ref, unresolvedExtensionResult(declared.ref, declared.source));
            return [[declared.ref, declared] as const];
          }),
        );

        for (const { index, ref, select } of catalog) {
          const declared = declarations.get(ref);
          const release = select(declared?.versionRange);
          if (release === undefined) continue;
          const matches = packagesToPackageUrlParts(release.packages).some((candidate) =>
            purlMatch(pkg.purl, candidate),
          );
          if (declared === undefined && !matches) continue;
          entries.set(
            ref,
            indexToExtensionResult(
              index,
              release,
              declared?.source ?? {
                type: "registry",
                url: new URL(AGENTXM_REGISTRY_URL),
              },
              declared === undefined
                ? ["extension"]
                : matches
                  ? ["package", "extension"]
                  : ["package"],
              declared !== undefined && matches,
            ),
          );
        }

        return {
          purl,
          version: pkg.version,
          status: "resolved" as const,
          extensions: [...entries.values()],
        };
      });

      return { results } satisfies DiscoverPackagesResponse;
    }),
  };
  const openContent = makeAccessibleContent(
    client.validateExtensionAccessBatch,
    readAdmittedArchive,
    Effect.succeed(
      new RegistryAuthorityContext({ id: globalThis.crypto.randomUUID(), generation: 0 }),
    ),
  );
  // With a single item and no caller-supplied callback, the admission's bytes
  // are the response for both exact identities and freshly selected ranges.
  const readSingle = (selected: ValidateExtensionAccessArgs) =>
    admitLocalArchive(selected).pipe(
      Effect.map((verified) => ({
        archive: verified.bytes,
        verified,
        ...lifecycleWarnings(selected.exact),
      })),
    );
  return {
    ...client,
    withAccessibleContent: (items, use) =>
      openContent(items, use).pipe(Effect.withSpan("LocalRegistry.withAccessibleContent")),
    getExtensionPackage: Effect.fnUntraced(function* (args: GetExtensionPackageArgs) {
      if (args.exact !== undefined) return yield* readSingle(args);
      const index = yield* client.getExtensionIndex(args);
      if (Option.isNone(index))
        return yield* new RegistryOperationFailed({
          category: "not_found",
          detail: "Local Registry extension is unavailable.",
        });
      const entry = resolveVersionEntry(index.value.versions, args.version);
      if (Option.isNone(entry))
        return yield* new RegistryOperationFailed({
          category: "not_found",
          detail: "No local Registry version matches the requested constraint.",
        });
      const selected = {
        ...args,
        exact: {
          version: entry.value.version,
          integrity: entry.value.integrity,
          publisherBindingId: index.value.publisherBindingId,
          lifecycleWarnings: extensionLifecycleWarnings(index.value, entry.value),
        },
      };
      return yield* readSingle(selected);
    }),
  };
};
