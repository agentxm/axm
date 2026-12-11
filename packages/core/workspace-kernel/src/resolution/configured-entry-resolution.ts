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
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { ReleaseAgeEvaluation } from "@agentxm/extension-model/unstable/extensions/release-age";
import type { Source } from "@agentxm/extension-model/unstable/sources/types";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import type { VersionRange } from "@agentxm/extension-model/unstable/version-constraints";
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

import type { ConfiguredRegistryResolution, ResolvedConfiguredEntry } from "./configured-entry.js";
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

/** A concrete evaluation for callers already selecting Registry releases. */
export const makeConfiguredReleaseAgeEvaluation = () =>
  Effect.flatMap(DateTime.now, readConfiguredReleaseAgeEvaluation);

/** One preparation cutoff; settings policy is read only when selection needs it. */
export const makeConfiguredReleaseAgePolicy = () =>
  Effect.gen(function* () {
    const evaluatedAt = yield* DateTime.now;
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

type ConfiguredRegistryRef = Extract<
  ConfiguredRegistryResolution,
  { readonly kind: "selected" | "exempted" }
>["ref"];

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

export const settleRegistryResolution = (resolution: ConfiguredRegistryResolution) =>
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
        requestedRange: Option.getOrUndefined(resolution.versionRange),
      },
      resolution,
      resolution.ref.version,
    );
    return {
      ref: resolution.ref,
      versionRange: resolution.versionRange,
      ...(holdbacks.length === 0 && bypasses.length === 0
        ? {}
        : { releaseAge: { holdbacks, bypasses } }),
    };
  });

const prepareConfiguredRegistryRef = (
  name: string,
  source: string,
  expectedType: ExtensionType,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange: Option.Option<VersionRange> | undefined,
  classifiedSource: Source,
) =>
  prepareConfiguredRegistryEntry(
    name,
    source,
    expectedType,
    releaseAgeEvaluation,
    selectionRange,
    classifiedSource,
  ).pipe(
    Effect.map((resolve) =>
      resolve.pipe(
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.succeed(Option.none<ResolvedConfiguredEntry<ConfiguredRegistryRef>>()),
            onSome: (resolution) =>
              settleRegistryResolution(resolution).pipe(Effect.map(Option.some)),
          }),
        ),
      ),
    ),
  );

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
        const pattern = parseSourceQualifiedRegistrySourcePatternParts(source);
        if (
          pattern?.name === undefined ||
          pattern.type !== toExtensionTypePlural(type) ||
          (type !== "mcp-server" && name !== pattern.name)
        )
          return undefined;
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
    if (isWorkspaceSourceLocator(source)) return Effect.succeed(Option.none());

    const resolvedSource =
      classifiedSource ?? (yield* classifyConfiguredSource(name, source, expectedType));
    if (resolvedSource.type !== "registry") return Effect.succeed(Option.none());

    const parsedPattern = parseSourceQualifiedRegistrySourcePatternParts(source);
    const pluralType = parsedPattern?.type;
    const expectedPlural = toExtensionTypePlural(expectedType);
    if (pluralType !== undefined && pluralType !== expectedPlural) {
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
    const owner = parsedPattern?.owner ?? Option.getOrUndefined(resolvedSource.owner);
    if (owner === undefined) {
      return yield* new ExtensionResolutionFailed({
        category: "validation",
        detail: `Configured Registry source for ${expectedType} "${name}" must include an owner`,
      });
    }
    const versionRange = Option.fromUndefinedOr(parsedPattern?.versionRange);
    const registryName = expectedType === "mcp-server" ? (parsedPattern?.name ?? name) : name;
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
  });

type ConfiguredRefFor<TType extends ExtensionType> = Extract<
  ExtensionRef,
  { readonly type: TType }
>;

interface ConfiguredRefConstructor<TType extends ExtensionType> {
  readonly type: TType;
  readonly isRef: (ref: ExtensionRef) => ref is ConfiguredRefFor<TType>;
  readonly name: (ref: ConfiguredRefFor<TType>) => string;
}

const skillRefConstructor: ConfiguredRefConstructor<"skill"> = {
  type: "skill",
  isRef: (ref): ref is ConfiguredRefFor<"skill"> => ref.type === "skill",
  name: (ref) => ref.skill.name,
};

const mcpServerRefConstructor: ConfiguredRefConstructor<"mcp-server"> = {
  type: "mcp-server",
  isRef: (ref): ref is ConfiguredRefFor<"mcp-server"> => ref.type === "mcp-server",
  name: (ref) => ref.server.name,
};

const subagentRefConstructor: ConfiguredRefConstructor<"subagent"> = {
  type: "subagent",
  isRef: (ref): ref is ConfiguredRefFor<"subagent"> => ref.type === "subagent",
  name: (ref) => ref.subagent.name,
};

const ruleRefConstructor: ConfiguredRefConstructor<"rule"> = {
  type: "rule",
  isRef: (ref): ref is ConfiguredRefFor<"rule"> => ref.type === "rule",
  name: (ref) => ref.rule.name,
};

const hookRefConstructor: ConfiguredRefConstructor<"hook"> = {
  type: "hook",
  isRef: (ref): ref is ConfiguredRefFor<"hook"> => ref.type === "hook",
  name: (ref) => ref.hook.name,
};

const knowledgeRefConstructor: ConfiguredRefConstructor<"knowledge"> = {
  type: "knowledge",
  isRef: (ref): ref is ConfiguredRefFor<"knowledge"> => ref.type === "knowledge",
  name: (ref) => ref.knowledge.name,
};

const packRefConstructor: ConfiguredRefConstructor<"pack"> = {
  type: "pack",
  isRef: (ref): ref is ConfiguredRefFor<"pack"> => ref.type === "pack",
  name: (ref) => ref.pack.name,
};

const prepareConfiguredEntry = <TType extends ExtensionType>(
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  refConstructor: ConfiguredRefConstructor<TType>,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
  verifiedHttpSkill?: SourceFindOptions["verifiedHttpSkill"],
) =>
  Effect.gen(function* () {
    const expectedType = refConstructor.type;
    const typeLabel = extensionTypeSentenceLabels[expectedType];

    if (isWorkspaceSourceLocator(source)) {
      const ref = yield* resolveConfiguredWorkspaceRef(name, source, expectedType);
      if (!refConstructor.isRef(ref)) {
        return yield* new ExtensionResolutionFailed({
          category: "internal",
          detail: `Workspace ${typeLabel} resolution returned ${ref.type}`,
        });
      }
      return Effect.succeed({ ref, versionRange: Option.none<VersionRange>() });
    }

    const resolvedSource =
      classifiedSource ?? (yield* classifyConfiguredSource(name, source, expectedType));
    const resolveRegistry = yield* prepareConfiguredRegistryRef(
      name,
      source,
      expectedType,
      releaseAgeEvaluation,
      selectionRange,
      resolvedSource,
    );
    return Effect.gen(function* () {
      const registry = yield* resolveRegistry;
      if (Option.isSome(registry)) {
        const ref = registry.value.ref;
        if (!refConstructor.isRef(ref)) {
          return yield* new ExtensionResolutionFailed({
            category: "internal",
            detail: `Registry returned a non-${typeLabel}`,
          });
        }
        return { ...registry.value, ref };
      }

      const providers = yield* SourceHostProviders;

      const parsedPattern = parseSourceQualifiedRegistrySourcePatternParts(source);
      const expectedPlural = toExtensionTypePlural(expectedType);
      const requestedOwner =
        parsedPattern?.type === expectedPlural
          ? Option.some(parsedPattern.owner)
          : resolvedSource.type === "registry"
            ? resolvedSource.owner
            : Option.none();
      const versionRange =
        resolvedSource.type === "registry" && parsedPattern?.type === expectedPlural
          ? Option.fromUndefinedOr(parsedPattern.versionRange)
          : Option.none<VersionRange>();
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
          ? (yield* (yield* SettingsReader).entries("mcp-server"))[name]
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
          ...(verifiedHttpSkill === undefined ? {} : { verifiedHttpSkill }),
          names: selectedNames,
          type: expectedType,
          owner: requestedOwner,
          versionRange,
        })
        .pipe(
          Effect.map((entries) => entries.filter(refConstructor.isRef)),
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

      const matches = refs.filter((candidate) => {
        const entry: ExtensionRef = candidate;
        return nativeComponent === undefined
          ? refConstructor.name(candidate) === name
          : entry.type === "mcp-server" &&
              (entry.refType === "local" || entry.refType === "git-hosted") &&
              entry.nativeComponent?.name === nativeComponent.name &&
              entry.nativeComponent.configPath === nativeComponent.configPath &&
              entry.nativeComponent.format === nativeComponent.format;
      });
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
        versionRange: ref.refType === "registry" ? versionRange : Option.none(),
      };
    });
  });

const resolveConfiguredEntry = <TType extends ExtensionType>(
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  refConstructor: ConfiguredRefConstructor<TType>,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
  verifiedHttpSkill?: SourceFindOptions["verifiedHttpSkill"],
) =>
  prepareConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    refConstructor,
    selectionRange,
    classifiedSource,
    verifiedHttpSkill,
  ).pipe(Effect.flatten);

export const prepareConfiguredPack = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  classifiedSource?: Source,
) =>
  prepareConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    packRefConstructor,
    undefined,
    classifiedSource,
  );

export const resolveConfiguredSkill = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
  verifiedHttpSkill?: SourceFindOptions["verifiedHttpSkill"],
) =>
  resolveConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    skillRefConstructor,
    selectionRange,
    classifiedSource,
    verifiedHttpSkill,
  );

export const resolveConfiguredMcpServer = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
) =>
  resolveConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    mcpServerRefConstructor,
    selectionRange,
    classifiedSource,
  );

export const resolveConfiguredSubagent = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
) =>
  resolveConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    subagentRefConstructor,
    selectionRange,
    classifiedSource,
  );

export const resolveConfiguredRule = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
) =>
  resolveConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    ruleRefConstructor,
    selectionRange,
    classifiedSource,
  );

export const resolveConfiguredHook = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
) =>
  resolveConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    hookRefConstructor,
    selectionRange,
    classifiedSource,
  );

export const resolveConfiguredKnowledge = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
) =>
  resolveConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    knowledgeRefConstructor,
    selectionRange,
    classifiedSource,
  );

export const resolveConfiguredPack = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  selectionRange?: Option.Option<VersionRange>,
  classifiedSource?: Source,
) =>
  resolveConfiguredEntry(
    name,
    source,
    releaseAgeEvaluation,
    packRefConstructor,
    selectionRange,
    classifiedSource,
  );
