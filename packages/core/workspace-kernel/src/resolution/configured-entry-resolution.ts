/**
 * Configured-entry resolution: the requested source of every configured
 * extension resolved to one accepted ref under the minimum-release-age
 * policy, with the holdback and bypass evidence the operation records.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type * as FileSystem from "effect/FileSystem";
import type * as Config from "effect/Config";
import * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import { RegistryClientFactory } from "@agentxm/registry-client";

import {
  extensionTypeSentenceLabels,
  parseSourceQualifiedRegistrySourcePatternParts,
  toExtensionTypePlural,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions";
import {
  extensionRefName,
  isExtensionRefOfType,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { ReleaseAgeEvaluation } from "@agentxm/extension-model/unstable/extensions/release-age";
import type { Source } from "@agentxm/extension-model/unstable/sources/types";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import type { VersionRange } from "@agentxm/extension-model/unstable/version-constraints";
import { makeWorkspaceObservation } from "../operations/index.js";
import { resolveSource, SourceHostProviders, WorkspaceCatalog } from "../sources/index.js";
import type { SourceFindOptions, SourceResolutionFailure } from "../sources/index.js";
import {
  acceptedResolutionRef,
  DesiredStateReader,
  LockfileReader,
  resolveWorkspaceExtensionRef,
  SettingsReader,
  WorkspaceLocation,
} from "../workspace-state/index.js";
import type { AcceptedCanonicalRefError } from "../workspace-state/index.js";

import type { ConfiguredRegistryResolution } from "./configured-entry.js";
import { ExtensionResolutionFailed } from "./errors.js";
import { parseMinimumReleaseAge, releaseAgeRecords } from "./release-age-policy.js";
import { ReleaseAgePosture } from "./release-age-posture.js";

const readConfiguredReleaseAgeEvaluation = (evaluatedAt: DateTime.Utc) =>
  Effect.gen(function* () {
    const mode = yield* ReleaseAgePosture;
    const settings = yield* SettingsReader;
    const minimumReleaseAge = yield* parseMinimumReleaseAge(yield* settings.minimumReleaseAge);
    const exclude = yield* settings.minimumReleaseAgeExclude;
    return {
      minimumReleaseAge,
      evaluatedAt,
      mode,
      exclude,
    } satisfies ReleaseAgeEvaluation;
  });

// Nested preparations, including each replacement in a migration, use the
// same cutoff as the surrounding candidate. A fresh preparation reads anew.
const releaseAgeCutoff = makeWorkspaceObservation<DateTime.Utc, never>("documents")(
  "release-age",
  DateTime.now,
);

/** A concrete evaluation for callers already selecting Registry releases. */
export const makeConfiguredReleaseAgeEvaluation = () =>
  Effect.flatMap(releaseAgeCutoff, readConfiguredReleaseAgeEvaluation);

/** One preparation cutoff; settings policy is read only when selection needs it. */
export const makeConfiguredReleaseAgePolicy = () =>
  Effect.gen(function* () {
    const evaluatedAt = yield* releaseAgeCutoff;
    const settings = yield* SettingsReader;
    const mode = yield* ReleaseAgePosture;
    const read = yield* Effect.cached(
      readConfiguredReleaseAgeEvaluation(evaluatedAt).pipe(
        Effect.provideService(SettingsReader, settings),
        Effect.provideService(ReleaseAgePosture, mode),
      ),
    );
    return { evaluatedAt, read };
  });
export type ConfiguredReleaseAgePolicy = Effect.Success<
  ReturnType<typeof makeConfiguredReleaseAgePolicy>
>;

/** Keep the classified source through candidate preparation and source discovery. */
export const classifyConfiguredSource = (
  name: string,
  source: string,
  expectedType: ExtensionType,
) =>
  resolveSource(source, { expectedType }).pipe(
    Effect.mapError((failure) =>
      failure._tag === "ConfigError"
        ? failure
        : new ExtensionResolutionFailed({
            category: "validation",
            detail: `Invalid ${expectedType} source for ${name}: ${failure.detail}`,
            cause: failure,
          }),
    ),
    Effect.withSpan("axm.resolve.configured-source", { attributes: { "axm.work.count": 1 } }),
  );

const resolveConfiguredWorkspaceRef = (name: string, source: string, expectedType: ExtensionType) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const layout = yield* Ref.get(location.layout);
    return yield* resolveWorkspaceExtensionRef({
      settingsName: name,
      source,
      expectedType,
      layout,
      scope: location.scope,
    });
  });

/**
 * Turn a Registry selection into a resolved reference and its policy evidence. Unavailable,
 * conflicting or held releases fail resolution.
 */
export const settleRegistryResolution = (resolution: ConfiguredRegistryResolution, root?: string) =>
  Effect.gen(function* () {
    if (resolution.kind === "not_found") {
      return yield* new ExtensionResolutionFailed({
        category: "not_found",
        detail: `Extension "${resolution.target}" could not be found in its source`,
        suggestions: [{ description: "Verify the requested Registry source." }],
      });
    }
    if (resolution.kind === "version_unsatisfied") {
      return yield* new ExtensionResolutionFailed({
        category: "conflict",
        title: "No compatible version",
        detail: `${resolution.target} has no visible version satisfying ${resolution.requestedRange}`,
      });
    }
    if (resolution.kind === "policy_held") {
      return yield* new ExtensionResolutionFailed({
        category: "conflict",
        title: "Release held by minimum release age",
        detail: `${resolution.target}@${resolution.candidate.version} is held by the minimum release age until ${resolution.candidate.eligibleAt}`,
        // Both routes are reachable from wherever the operator is standing:
        // the exemption is declared once, the flag lasts one run.
        recover: `Declare ${resolution.target} in minimumReleaseAgeExclude, or rerun this command with --ignore-release-age to take it for this run only.`,
      });
    }

    const { holdbacks, bypasses } = releaseAgeRecords(
      {
        target: resolution.target,
        ...(root === undefined ? {} : { dependencyPath: [root, resolution.target] }),
        currentVersion: resolution.acceptedVersion,
        requestedRange: Option.getOrUndefined(resolution.versionRange),
      },
      resolution,
    );
    return {
      ref: resolution.ref,
      versionRange: resolution.versionRange,
      ...(holdbacks.length === 0 && bypasses.length === 0
        ? {}
        : { releaseAge: { holdbacks, bypasses } }),
    };
  });

const configuredRegistryDeclaration = (name: string, source: string, expectedType: ExtensionType) =>
  Effect.gen(function* () {
    const parsedPattern = parseSourceQualifiedRegistrySourcePatternParts(source);
    const pluralType = parsedPattern?.type;
    if (pluralType !== undefined && pluralType !== toExtensionTypePlural(expectedType)) {
      return yield* new ExtensionResolutionFailed({
        category: "validation",
        detail: `Configured ${expectedType} "${name}" uses a ${pluralType} Registry source`,
      });
    }
    if (
      expectedType !== "mcp-server" &&
      parsedPattern?.name !== undefined &&
      parsedPattern.name !== name
    ) {
      return yield* new ExtensionResolutionFailed({
        category: "validation",
        detail: `Configured ${expectedType} "${name}" points to Registry extension "${parsedPattern.name}"`,
      });
    }
    return parsedPattern;
  });

/**
 * Observe the independent, explicitly declared Registry identities together.
 * A Pack's exclusive members only become demands after its manifest is selected.
 * The Registry read phase owns authority, request size and observation lifetime.
 */
export const observeDeclaredRegistrySelections = (
  entries: ReadonlyArray<{
    readonly type: ExtensionType;
    readonly name: string;
    readonly source: string;
  }>,
) =>
  Effect.gen(function* () {
    const demands = yield* Effect.forEach(entries, ({ type, name, source }) =>
      Effect.gen(function* () {
        const pattern = yield* configuredRegistryDeclaration(name, source, type);
        if (pattern?.name === undefined) return undefined;
        const resolved = yield* classifyConfiguredSource(name, source, type);
        if (resolved.type !== "registry" || resolved.location.transport === "file")
          return undefined;
        return {
          endpoint: resolved.location,
          identity: { type, name: pattern.name, owner: pattern.owner },
        };
      }).pipe(Effect.option, Effect.map(Option.getOrUndefined)),
    );
    const ready = demands.filter((demand) => demand !== undefined);
    if (ready.length > 1) yield* (yield* RegistryClientFactory).observeReadySelections(ready);
  });

/**
 * Finish workspace I/O before starting sibling Registry selections.
 *
 * `selectionRange` is the desired-state graph's effective constraint for the
 * entry: the Registry selects within it, while the returned `versionRange`
 * stays the range the entry itself declares, because that is the intent a
 * planner records. Omitted, the declared range is the selection range.
 */
export const prepareConfiguredRegistryEntry = (
  name: string,
  source: string,
  expectedType: ExtensionType,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
): Effect.Effect<
  Effect.Effect<
    Option.Option<ConfiguredRegistryResolution>,
    SourceResolutionFailure,
    SourceHostProviders | Scope.Scope
  >,
  | ExtensionResolutionFailed
  | AcceptedCanonicalRefError
  | Config.ConfigError
  | Effect.Error<ConfiguredReleaseAgePolicy["read"]>,
  | WorkspaceCatalog
  | WorkspaceLocation
  | SettingsReader
  | LockfileReader
  | DesiredStateReader
  | FileSystem.FileSystem
  | RegistryClientFactory
  | Path.Path
> =>
  Effect.gen(function* () {
    if (isWorkspaceSourceLocator(source)) return;

    const resolvedSource =
      classifiedSource ?? (yield* classifyConfiguredSource(name, source, expectedType));
    if (resolvedSource.type !== "registry") return;

    const parsedPattern = yield* configuredRegistryDeclaration(name, source, expectedType);
    const owner = parsedPattern?.owner ?? Option.getOrUndefined(resolvedSource.owner);
    if (owner === undefined) {
      return yield* new ExtensionResolutionFailed({
        category: "validation",
        detail: `Configured Registry source for ${expectedType} "${name}" must include an owner`,
      });
    }
    const versionRange = Option.fromUndefinedOr(parsedPattern?.versionRange);
    const registryName = parsedPattern?.name ?? name;
    const acceptedRef = yield* acceptedResolutionRef({
      type: expectedType,
      name,
    });
    const accepted = Option.flatMap(acceptedRef, (ref) =>
      ref.refType === "registry" && ref.owner === owner && ref.name === registryName
        ? Option.some({
            version: ref.version,
            publisherBindingId: ref.publisherBindingId,
          })
        : Option.none(),
    );
    const evaluation = yield* releaseAgeEvaluation.read;
    return { resolvedSource, registryName, owner, versionRange, accepted, evaluation };
  }).pipe(
    Effect.map((selection) => {
      if (selection === undefined) return Effect.succeedNone;
      const { resolvedSource, registryName, owner, versionRange, accepted, evaluation } = selection;
      return Effect.gen(function* () {
        const providers = yield* SourceHostProviders;
        const resolution = yield* providers.resolveNamedRegistry(resolvedSource, {
          name: registryName,
          type: expectedType,
          owner,
          versionRange: selectionRange ?? versionRange,
          releaseAgeEvaluation: evaluation,
          ...(Option.isSome(accepted) ? { accepted: accepted.value } : {}),
        });
        const acceptedVersion =
          Option.isSome(accepted) &&
          (resolution.kind === "selected" || resolution.kind === "exempted") &&
          resolution.ref.version === accepted.value.version &&
          resolution.ref.publisherBindingId === accepted.value.publisherBindingId
            ? accepted.value.version
            : undefined;
        return Option.some({
          ...resolution,
          versionRange,
          ...(acceptedVersion === undefined ? {} : { acceptedVersion }),
        });
      });
    }),
  );

interface ConfiguredEntryRequest<T extends ExtensionType> {
  readonly type: T;
  readonly name: string;
  readonly source: string;
  readonly releaseAgeEvaluation: ConfiguredReleaseAgePolicy;
  /** Select within the effective constraint but record the declaration's own range. */
  readonly selectionRange?: Option.Option<VersionRange> | undefined;
  readonly classifiedSource?: Source;
  readonly acceptedHttpSkill?: SourceFindOptions["acceptedHttpSkill"];
}

/** Capture the workspace reads before a caller schedules source queries. */
export const prepareConfiguredEntry = <T extends ExtensionType>({
  type: expectedType,
  name,
  source,
  releaseAgeEvaluation,
  selectionRange,
  classifiedSource,
  acceptedHttpSkill,
}: ConfiguredEntryRequest<T>) =>
  Effect.gen(function* () {
    const isExpected = isExtensionRefOfType(expectedType);
    const typeLabel = extensionTypeSentenceLabels[expectedType];

    if (isWorkspaceSourceLocator(source)) {
      const resolution = Effect.flatMap(
        resolveConfiguredWorkspaceRef(name, source, expectedType),
        (ref) =>
          isExpected(ref)
            ? Effect.succeed({ ref, versionRange: Option.none<VersionRange>() })
            : new ExtensionResolutionFailed({
                category: "internal",
                detail: `Workspace ${typeLabel} resolution returned ${ref.type}`,
              }),
      );
      return yield* Effect.map(resolution, Effect.succeed);
    }

    const resolvedSource =
      classifiedSource ?? (yield* classifyConfiguredSource(name, source, expectedType));
    return yield* prepareConfiguredRegistryEntry(
      name,
      source,
      expectedType,
      releaseAgeEvaluation,
      selectionRange,
      resolvedSource,
    ).pipe(
      Effect.map((resolveRegistry) =>
        Effect.gen(function* () {
          const registry = yield* resolveRegistry;
          if (Option.isSome(registry)) {
            const resolved = yield* settleRegistryResolution(registry.value);
            const ref = resolved.ref;
            if (!isExpected(ref)) {
              return yield* new ExtensionResolutionFailed({
                category: "internal",
                detail: `Registry returned a non-${typeLabel}`,
              });
            }
            return { ...resolved, ref };
          }

          const providers = yield* SourceHostProviders;

          const parsedPattern = parseSourceQualifiedRegistrySourcePatternParts(source);
          const requestedOwner =
            parsedPattern?.type === toExtensionTypePlural(expectedType)
              ? Option.some(parsedPattern.owner)
              : Option.none();
          // A configured path names the selected member; accepted distribution
          // context identifies the source root whose declarations still govern it.
          const accepted =
            expectedType === "skill" &&
            (resolvedSource.type === "local" || resolvedSource.type === "git")
              ? yield* acceptedResolutionRef({ type: "skill", name })
              : Option.none();
          const path = yield* Path.Path;
          const workspace = yield* WorkspaceLocation;
          const selectedLocalPath =
            resolvedSource.type === "local"
              ? path.resolve(workspace.baseDir, resolvedSource.path)
              : undefined;
          const distribution =
            Option.isSome(accepted) &&
            accepted.value.refType === "local" &&
            resolvedSource.type === "local" &&
            path.resolve(accepted.value.source.path) === selectedLocalPath
              ? accepted.value.distribution
              : undefined;
          const acceptedGitSkill =
            Option.isSome(accepted) &&
            accepted.value.refType === "git-hosted" &&
            resolvedSource.type === "git" &&
            printSourceParams(accepted.value.source) === printSourceParams(resolvedSource) &&
            accepted.value.distribution !== undefined
              ? accepted.value
              : undefined;
          const discoverySource =
            resolvedSource.type === "local" &&
            selectedLocalPath !== undefined &&
            distribution !== undefined
              ? {
                  ...resolvedSource,
                  path: path.resolve(
                    selectedLocalPath,
                    ...[distribution.componentPath, distribution.packageRoot].flatMap((part) =>
                      part
                        .split("/")
                        .filter((segment) => segment !== ".")
                        .map(() => ".."),
                    ),
                  ),
                }
              : acceptedGitSkill !== undefined
                ? { ...acceptedGitSkill.source, subPath: Option.none<string>() }
                : resolvedSource;
          const configuredMcp =
            expectedType === "mcp-server"
              ? (yield* SettingsReader.entries("mcp-server"))[name]
              : undefined;
          const nativeComponent =
            configuredMcp?.kind === "sourced" && configuredMcp.source === source
              ? configuredMcp.nativeComponent
              : undefined;
          const selectedNames =
            nativeComponent !== undefined
              ? [nativeComponent.name]
              : acceptedGitSkill?.sourcePath !== undefined
                ? [acceptedGitSkill.sourcePath]
                : selectedLocalPath !== undefined &&
                    discoverySource.type === "local" &&
                    distribution !== undefined
                  ? [
                      path
                        .relative(discoverySource.path, selectedLocalPath)
                        .split(path.sep)
                        .join("/") || ".",
                    ]
                  : [name];
          const refs = yield* providers
            .find(discoverySource, {
              ...(acceptedHttpSkill === undefined ? {} : { acceptedHttpSkill }),
              names: selectedNames,
              type: expectedType,
              owner: requestedOwner,
              versionRange: Option.none(),
            })
            .pipe(
              Effect.mapError((cause) =>
                cause._tag === "ConfigError"
                  ? cause
                  : new ExtensionResolutionFailed({
                      category: "internal",
                      detail: `Failed to resolve configured ${typeLabel} "${name}"`,
                      ...(expectedType === "knowledge"
                        ? {}
                        : {
                            suggestions: [
                              {
                                description: `Verify the configured source is reachable and still contains the ${typeLabel}.`,
                              },
                            ],
                          }),
                      cause,
                    }),
              ),
            );

          const matches = refs
            .filter(isExpected)
            .filter((entry: ExtensionRef) =>
              nativeComponent === undefined
                ? extensionRefName(entry) === name
                : entry.type === "mcp-server" &&
                  (entry.refType === "local" || entry.refType === "git-hosted") &&
                  entry.nativeComponent?.name === nativeComponent.name &&
                  entry.nativeComponent.configPath === nativeComponent.configPath &&
                  entry.nativeComponent.format === nativeComponent.format,
            );
          if (matches.length > 1)
            return yield* new ExtensionResolutionFailed({
              category: "conflict",
              detail: `Configured ${typeLabel} "${name}" matches multiple source components`,
            });
          const ref = matches[0];
          if (ref === undefined) {
            return yield* new ExtensionResolutionFailed({
              category: "not_found",
              detail: `Configured ${typeLabel} "${name}" could not be found in its source`,
              ...(expectedType === "knowledge"
                ? {}
                : {
                    suggestions: [
                      {
                        description: `Verify the configured source still contains the ${typeLabel} or update axm.json.`,
                      },
                    ],
                  }),
            });
          }

          return {
            ref,
            versionRange: Option.none<VersionRange>(),
          };
        }),
      ),
    );
  });

/**
 * Prepare and resolve a configured entry of the expected type. Source and policy refusals fail
 * the effect.
 */
export const resolveConfiguredEntry = <T extends ExtensionType>(
  request: ConfiguredEntryRequest<T>,
) => prepareConfiguredEntry(request).pipe(Effect.flatten);
