/** Parse, discover, and settle source-backed install requests once. */

import * as Effect from "effect/Effect";
import { isGlobPattern } from "@agentxm/extension-model/unstable/extensions/name-patterns";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import type { InstallSelectionRequest } from "./selection.js";
import { acceptedInstallRequestRefs } from "./accepted-request.js";
import {
  findRetainedSourceComponents,
  retainedSelectionSatisfied,
  mergeRetainedSourceRefs,
} from "./retained-source-components.js";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import type * as Config from "effect/Config";
import * as DateTime from "effect/DateTime";
import {
  extensionTypeToPlural,
  parseSourceQualifiedRegistrySourcePatternParts,
  type Handle,
} from "@agentxm/extension-model/unstable/extensions";
import {
  extensionRefName,
  isExtensionRefOfType,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { parseInputPattern } from "@agentxm/extension-model/unstable/sources/parser";
import type { Source } from "@agentxm/extension-model/unstable/sources/types";
import {
  isExactVersionRequest,
  type VersionRange,
} from "@agentxm/extension-model/unstable/version-constraints";
import {
  SourceHostProviders,
  registryLoginSuggestions,
  sourceResolutionFailureCategory,
  resolveSource,
  type RegistryLookupProbe,
  type SourceResolutionFailure,
} from "@agentxm/workspace-kernel/sources";
import { installRefused, type OperationRefused } from "@agentxm/workspace-kernel/operations";
import type { BoundRegistryLookup } from "./registry-source-resolution.js";
import { resolveInstallSource, type LocatorInstallType } from "./source-routing.js";
import {
  sourceResolutionFailureDetail,
  sourceResolutionRefused,
  type ResolvedInstallRef,
  type ResolveInstallRequirements,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  makeConfiguredReleaseAgeEvaluation,
  settleRegistryResolution,
  normalizeReleaseAgeRecords,
  ExtensionResolutionFailed,
} from "@agentxm/workspace-kernel/resolution";

export type SourceInstallType = "hook" | "rule" | "knowledge" | "skill" | "subagent";
type InstallRef<T extends InstallableExtensionType> = Extract<ExtensionRef, { readonly type: T }>;

export interface ParsedInstallRequest {
  readonly source: Source;
  readonly names: ReadonlyArray<string>;
  readonly owner: Option.Option<Handle>;
  readonly versionRange: Option.Option<VersionRange>;
  readonly resolutionProbes: ReadonlyArray<RegistryLookupProbe>;
  readonly probe?: BoundRegistryLookup["probe"];
}

type CandidateRequest = Omit<ParsedInstallRequest, "resolutionProbes"> & {
  readonly localName?: string;
};

const selectsRegistryRelease = (request: CandidateRequest) =>
  request.source.type === "registry" &&
  !(Option.isSome(request.versionRange) && isExactVersionRequest(request.versionRange.value));

/** Resolve named Registry installs under the same policy as configured entries. */
const resolveRegistryInstallRefs = <T extends InstallableExtensionType>(
  type: T,
  request: CandidateRequest,
  names: ReadonlyArray<string>,
  selectionRange: Option.Option<string> = request.versionRange,
) =>
  Effect.gen(function* () {
    const source = request.source;
    if (source.type !== "registry" || Option.isNone(request.owner)) {
      return yield* installRefused({
        category: "validation",
        detail: "Named Registry installs require an owner",
      });
    }
    const owner = request.owner.value;
    const providers = yield* SourceHostProviders;
    const evaluation = yield* makeConfiguredReleaseAgeEvaluation();
    const refs = yield* Effect.forEach(names, (name) =>
      providers
        .resolveNamedRegistry(source, {
          name,
          type,
          owner,
          versionRange: selectionRange,
          releaseAgeEvaluation: evaluation,
        })
        .pipe(
          Effect.catch((cause) =>
            Effect.gen(function* () {
              if (cause._tag === "ConfigError") return yield* Effect.fail(cause);
              const suggestions =
                sourceResolutionFailureCategory(cause) === "not_found"
                  ? yield* registryLoginSuggestions([source.location])
                  : [];
              return yield* sourceResolutionRefused(cause, suggestions);
            }),
          ),
          Effect.flatMap((resolution) =>
            Effect.gen(function* () {
              const login =
                resolution.kind === "not_found"
                  ? yield* registryLoginSuggestions([source.location])
                  : [];
              return yield* settleRegistryResolution({
                ...resolution,
                versionRange: request.versionRange,
              }).pipe(
                Effect.mapError((cause) =>
                  login.length === 0
                    ? cause
                    : new ExtensionResolutionFailed({
                        ...cause,
                        suggestions: [...(cause.suggestions ?? []), ...login],
                      }),
                ),
              );
            }),
          ),
          Effect.flatMap((entry) => {
            const ref = entry.ref;
            return isExtensionRefOfType(ref, type)
              ? Effect.succeed({ ...entry, ref })
              : Effect.fail(
                  installRefused({
                    category: "internal",
                    detail: `Registry returned ${ref.type} for a ${type} request`,
                  }),
                );
          }),
        ),
    );
    return {
      refs,
      evaluation,
      releaseAge: {
        evaluatedAt: DateTime.formatIso(evaluation.evaluatedAt),
        holdbacks: normalizeReleaseAgeRecords(
          refs.flatMap((entry) => entry.releaseAge?.holdbacks ?? []),
        ),
        bypasses: normalizeReleaseAgeRecords(
          refs.flatMap((entry) => entry.releaseAge?.bypasses ?? []),
        ),
      },
    };
  });

const MESSAGES: Record<
  SourceInstallType,
  {
    readonly invalidSource: string;
    readonly notFound: string;
    readonly howToFix: (source: Source) => string;
    readonly discoverFailure?: (source: Source, cause: SourceResolutionFailure) => string;
  }
> = {
  hook: {
    invalidSource: "Invalid hooks source",
    notFound: "No hook extensions found in source",
    howToFix: () => "Verify the source contains hook extensions",
  },
  rule: {
    invalidSource: "Invalid rule source",
    notFound: "No rules found in source",
    howToFix: () => "Verify the source contains rules",
  },
  knowledge: {
    invalidSource: "Invalid knowledge source",
    notFound: "No knowledge bundles found in source",
    howToFix: () => "Verify the source contains knowledge bundles",
  },
  skill: {
    invalidSource: "Invalid source",
    notFound: "No skills found in source",
    howToFix: (source) =>
      source.type === "registry"
        ? "Verify the owner and skill name exist in the configured registry"
        : source.type === "local"
          ? "Verify the source path contains directories with SKILL.md files"
          : "Verify the source contains skill directories with SKILL.md files",
  },
  subagent: {
    invalidSource: "Invalid source",
    notFound: "No subagents found in source",
    howToFix: (source) =>
      source.type === "registry"
        ? "Verify the owner and subagent name exist in the configured registry."
        : source.type === "local"
          ? "Verify the source path contains subagent packages with subagent.json and its referenced files."
          : "Verify the source contains subagent packages with subagent.json and its referenced files.",
    discoverFailure: (source, cause) =>
      source.type === "registry"
        ? sourceResolutionFailureDetail(cause).includes("not implemented")
          ? "Remote registry discovery is not yet supported for HTTP(S) sources. Use a file:// registry source, or install from github:owner/repo."
          : "Verify the configured registry is reachable and contains the requested owner/subagent."
        : source.type === "local"
          ? "Verify the source path contains subagent packages with subagent.json and its referenced files."
          : "Verify the source is reachable and contains valid subagent directories.",
  },
};

export const parseRegistryQualifiedInstallRequest = (
  type: "hook" | "rule" | "knowledge",
  source: string,
): Effect.Effect<ParsedInstallRequest, OperationRefused, ResolveInstallRequirements> =>
  Effect.gen(function* () {
    const input = source.trim();
    const parsed = parseSourceQualifiedRegistrySourcePatternParts(input);
    const resolved = yield* resolveSource(input).pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "validation",
          detail: `${MESSAGES[type].invalidSource}: ${cause.message}`,
          cause,
        }),
      ),
    );
    const matching = parsed?.type === extensionTypeToPlural[type] ? parsed : undefined;
    return {
      source: resolved,
      names: matching?.name === undefined ? [] : [matching.name],
      owner:
        matching === undefined
          ? resolved.type === "registry"
            ? resolved.owner
            : Option.none<Handle>()
          : Option.some(matching.owner),
      versionRange:
        resolved.type === "registry" && matching !== undefined
          ? Option.fromUndefinedOr(matching.versionRange)
          : Option.none<VersionRange>(),
      resolutionProbes: [],
    } satisfies ParsedInstallRequest;
  });

export const parseLocatorInstallRequest = (
  type: LocatorInstallType,
  args: { readonly source: string; readonly names: ReadonlyArray<string> },
): Effect.Effect<
  ParsedInstallRequest,
  OperationRefused | Config.ConfigError,
  ResolveInstallRequirements
> =>
  Effect.gen(function* () {
    const parsedOption = parseInputPattern(args.source.trim());
    if (Option.isNone(parsedOption)) {
      return yield* installRefused({
        category: "validation",
        detail: "Invalid source: Unable to parse source",
        recover:
          "Valid formats: local path, github:owner/repo, gitlab:owner/repo, or https://example.com",
      });
    }
    const parsed = parsedOption.value;
    const resolutionProbes: Array<RegistryLookupProbe> = [];
    const resolved = yield* resolveInstallSource(type, parsed, {
      onRegistryProbe: (probe) => {
        resolutionProbes.push(probe);
      },
    }).pipe(
      Effect.mapError((cause) =>
        cause._tag === "OperationRefused" || cause._tag === "ConfigError"
          ? cause
          : sourceResolutionRefused(cause),
      ),
    );
    // Explicit selectors can name a different package from the locator.
    const route = !("probe" in resolved)
      ? { source: resolved }
      : args.names.length === 0
        ? resolved
        : { source: yield* resolved.probe };
    const names =
      args.names.length > 0
        ? args.names
        : parsed.pattern.pattern === "name-input"
          ? [parsed.pattern.name]
          : parsed.pattern.pattern === "registry-pattern-input" &&
              Option.isSome(parsed.pattern.name)
            ? [parsed.pattern.name.value]
            : [];
    const owner =
      parsed.pattern.pattern === "registry-pattern-input"
        ? Option.some(parsed.pattern.owner)
        : route.source.type === "registry"
          ? route.source.owner
          : Option.none<Handle>();
    return {
      ...route,
      names,
      owner,
      versionRange:
        parsed.pattern.pattern === "registry-pattern-input"
          ? parsed.pattern.versionRange
          : Option.none<VersionRange>(),
      resolutionProbes,
    } satisfies ParsedInstallRequest;
  });

/**
 * Discovery never prompts. A named Registry range can resolve up front, while
 * a broad request resolves only the names the shared picker actually takes.
 */
export const openInstallCandidates = <T extends InstallableExtensionType>(
  selection: InstallSelectionRequest & { readonly type: T },
  request: CandidateRequest,
  fresh: Effect.Effect<
    ReadonlyArray<ExtensionRef>,
    OperationRefused | Config.ConfigError,
    ResolveInstallRequirements
  >,
  selectionRange: Option.Option<string> = request.versionRange,
) =>
  Effect.gen(function* () {
    const { type } = selection;
    const matches = isExtensionRefOfType(type);
    const repeat = yield* Effect.result(acceptedInstallRequestRefs({ ...request, type }));
    const repeated = Result.isSuccess(repeat) ? repeat.success.filter(matches) : [];
    const accepted = repeated.length > 0;
    // Keep the original locator refusal ahead of a conflicting local package.
    if (!accepted && request.probe !== undefined) yield* request.probe;
    if (Result.isFailure(repeat)) return yield* Effect.fail(repeat.failure);
    const resolve = (names: ReadonlyArray<string>) =>
      resolveRegistryInstallRefs(type, request, names, selectionRange);
    const registry = !accepted && selectsRegistryRelease(request);
    const named =
      registry && request.names.length > 0 && request.names.every((name) => !isGlobPattern(name))
        ? yield* resolve(request.names)
        : undefined;
    // A complete repeat already inspected its accepted package. Broad
    // discovery must still verify the retained source before adding names.
    const retained = accepted
      ? []
      : (yield* findRetainedSourceComponents(request.source, type)).filter(matches);
    // One retained match already establishes that unattended selection
    // needs a name or --all. Only a picker or --all needs every sibling.
    const needsSelector =
      retained.length > 0 &&
      selection.selectors.length === 0 &&
      selection.nonInteractive &&
      !selection.all;
    const discovered = accepted
      ? repeated
      : named !== undefined
        ? named.refs.map(({ ref }) => ref)
        : needsSelector || retainedSelectionSatisfied(retained, request.names)
          ? retained
          : mergeRetainedSourceRefs(retained, yield* fresh).filter(matches);
    return {
      discovered,
      accepted,
      // A prompt retires the discovery view. Ask for a query again so a
      // release chosen interactively uses fresh metadata.
      resolveSelected: (selected: ReadonlyArray<InstallRef<T>>) =>
        registry && named === undefined
          ? workspaceQuery(resolve(selected.map(extensionRefName)))
          : Effect.succeed(named),
    };
  });

export const discoverSourceRefs = (type: SourceInstallType, request: ParsedInstallRequest) =>
  Effect.gen(function* () {
    const sources = yield* SourceHostProviders;
    // Discovery accepts literal names. The picker expands patterns and
    // matches external Skill and Subagent selectors against discovered refs.
    const literalNames =
      !request.names.some(isGlobPattern) &&
      (request.source.type === "registry" || (type !== "skill" && type !== "subagent"));
    return yield* sources
      .find(request.source, {
        names: literalNames ? request.names : [],
        type,
        owner: request.owner,
        versionRange: selectsRegistryRelease(request) ? Option.none() : request.versionRange,
      })
      .pipe(
        Effect.mapError((cause) => {
          if (cause._tag === "ConfigError") return cause;
          const hint = MESSAGES[type].discoverFailure?.(request.source, cause);
          return sourceResolutionRefused(cause, hint === undefined ? [] : [{ description: hint }]);
        }),
      );
  });

export const missingSourceInstall = (type: SourceInstallType, request: ParsedInstallRequest) =>
  Effect.gen(function* () {
    const login =
      request.source.type === "registry"
        ? yield* registryLoginSuggestions([request.source.location])
        : [];
    return yield* installRefused({
      category: "not_found",
      detail: MESSAGES[type].notFound,
      suggestions: [...login, { description: MESSAGES[type].howToFix(request.source) }],
    });
  });

export const finalizeInstallRefs = <TRef extends InstallRef<SourceInstallType>>(
  request: ParsedInstallRequest,
  refs: ReadonlyArray<TRef>,
): ReadonlyArray<ResolvedInstallRef<TRef>> =>
  refs.map((ref) => ({
    ref,
    versionRange: ref.refType === "registry" ? request.versionRange : Option.none<VersionRange>(),
  }));
