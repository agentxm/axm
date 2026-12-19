/**
 * The configured-entry sweep an update performs.
 *
 * A workspace-wide update — and every `<type> update` that narrows it — asks
 * one question of each configured, enabled entry: given the source the
 * workspace declared and the constraint it recorded, which visible version
 * does that source resolve to now, and does it differ from the one already
 * accepted? A workspace-authored entry is locally authoritative and is
 * reported unchanged rather than re-resolved; an inline MCP connection has no
 * source to advance; an entry whose source cannot be resolved is reported as
 * a blocked unit rather than failing the sweep, so one unreachable Registry
 * does not stop every other advance.
 *
 * Resolution decides whether anything changed. The install planners run
 * only for changes and their affected dependencies. A Pack and its members
 * share one decision, as do components of a retained package.
 *
 * Pack advances resolve first, so every entry is planned against one proposed
 * desired-state graph: a target that a direct declaration and a Pack both
 * require advances within the one effective constraint that graph intersects
 * from every contributor, and a conflict blocks the entry and the Packs that
 * share it.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { LEGACY_WELL_KNOWN_INDEX_PATH } from "@agentxm/extension-model/unstable/sources/http-artifact";
import { OperationRequestBudget } from "@agentxm/host-primitives";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import type { RegistryClientFactory } from "@agentxm/registry-client";
import type * as Config from "effect/Config";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import type * as Scope from "effect/Scope";

import {
  heldBackReleaseWarnings,
  PackDependencyMissing,
  PackDependencyUnsatisfied,
  evaluationForDesiredNode,
  makeConfiguredReleaseAgePolicy,
  resolveConfiguredEntry,
  classifyConfiguredSource,
  type ConfiguredReleaseAgePolicy,
  type ResolvedConfiguredEntry,
  normalizeReleaseAgeRecords,
  ReleaseAgePosture,
  releaseAgeRecord,
  releaseAgeRecords,
  acceptedConfiguredResolution,
  requireAcceptedRegistryContent,
  acceptedPackDependencyResolver,
  prepareConfiguredRegistryEntry,
  observeDeclaredRegistrySelections,
} from "@agentxm/workspace-kernel/resolution";
import {
  type ReleaseAgeBypassRecord,
  type ReleaseAgeRecord,
  observeUnit,
  operationPresentation,
  type Plan,
  type PlannedJobStep,
  type JobStepResult,
  OperationRefused,
  installRefused,
  recoverySwitch,
  recoveryPositional,
  publicRecoveryValue,
} from "@agentxm/workspace-kernel/operations";

import {
  DesiredStateReader,
  LockfileReader,
  AcceptedResolutionWriter,
  acceptedRowKey,
  retainedPackageBindings,
  retainedPackageKeyForRef,
  SettingsReader,
  WorkspaceLocation,
  acceptedResolutionRef,
  acquisitionConfiguredEntries,
  effectiveDesiredConstraint,
  isSourcedDesiredExtension,
  type DesiredEffectiveConstraint,
  type DesiredStateGraph,
  type WorkspaceSettingsReadFailure,
  type WorkspaceStateReadFailure,
  desiredMcpSourceKey,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  installableExtensionTypes,
  type InstallableExtensionType,
  toInstallableExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import {
  isExtensionRefOfType,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  HookManager,
  KnowledgeManager,
  McpServerManager,
  PackManager,
  RuleManager,
  SkillManager,
  SubagentManager,
} from "@agentxm/workspace-kernel/materialization";
import {
  SourceHostProviders,
  WorkspaceCatalog,
  assessGitSelector,
  atAdvertisedGitRevision,
  listRemoteRefs,
  withSharedGitDiscoveryCheckouts,
} from "@agentxm/workspace-kernel/sources";
import { extensionTypePluralSentenceLabels } from "@agentxm/extension-model/unstable/extensions";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import { inlineMcpNotApplicablePlan } from "./inline-mcp-operation.js";
import {
  decodeVersionRangeSync,
  type VersionRange,
} from "@agentxm/extension-model/unstable/version-constraints";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions/common";

import {
  groupRetainedPackageSteps,
  proposedPackageRefs,
  retainedPackageKeysForStep,
  buildPackMemberStep,
  buildUnchangedUpdateStep,
  unchangedResolution,
  toTypedLabel,
  StepFailureConversion,
  type UnchangedResolution,
  type StepFailureConversionService,
  type InstallStepRequirements,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  type McpServerInstallIntent,
  planMcpServerInstall,
  settleMcpSourceIdentityFor,
} from "@agentxm/extension-kinds/mcp-connections";
import { type HookInstallIntent, planHookInstall } from "@agentxm/extension-kinds/hooks";
import {
  type KnowledgeInstallIntent,
  planKnowledgeInstall,
} from "@agentxm/extension-kinds/knowledge";
import {
  configuredEntryConstraintBlockPlan,
  configuredPackConstraintBlockPlan,
  type PackInstallIntent,
  type PackInstallRequirements,
  packUpdateGroups,
  planPackInstall,
  planUnchangedPack,
  readProposedGraph,
  selectPackGraph,
} from "@agentxm/extension-kinds/packs";
import { planRuleInstall, type RuleInstallIntent } from "@agentxm/extension-kinds/instructions";
import {
  gitHostedSkillArtifactSource,
  planSkillInstall,
  type SkillInstallIntent,
} from "@agentxm/extension-kinds/skills";
import {
  planSubagentInstall,
  type SubagentInstallIntent,
} from "@agentxm/extension-kinds/subagents";
import {
  WORKSPACE_UPDATE_EXECUTION_CAPABILITIES,
  WORKSPACE_UPDATE_HELD_RELEASE_POLICY,
} from "./atomicity.js";
import { gitDeclarationContains } from "@agentxm/extension-model/unstable/sources/forge-grammar";
import { AXM_SKILL_FQN } from "@agentxm/cli-maintenance/official-skill/domain";
import { InstructionMaintenanceFailed } from "@agentxm/workspace-kernel/projection";

export type WorkspaceUpdatableType = InstallableExtensionType;

/**
 * Everything sweeping the configured entries can fail with before a plan
 * exists: the feature's own refusals, whatever resolving one entry against
 * its source surfaced, and the workspace reads the sweep performs.
 */
export type ConfiguredUpdateFailure =
  | OperationRefused
  | Effect.Error<ReturnType<typeof resolveConfiguredEntry>>
  | WorkspaceStateReadFailure
  | WorkspaceSettingsReadFailure;

interface PlannedUpdate {
  readonly steps: ReadonlyArray<PlannedJobStep<InstallStepRequirements>>;
  readonly holdbacks: ReadonlyArray<ReleaseAgeRecord>;
  readonly bypasses: ReadonlyArray<ReleaseAgeBypassRecord>;
}

/** A selection that looks unchanged may still need its full plan if another
 * component advances the package. Packs sharing a member decide together. */
interface DeferredUpdatePlan {
  readonly entries: ReadonlyArray<UnchangedResolution>;
  readonly groupPackages?: ReadonlyArray<string>;
  readonly keep: () => PlannedUpdate;
  readonly plan: Effect.Effect<
    PlannedUpdate,
    ConfiguredUpdateFailure,
    WorkspaceUpdateCollectorContext
  >;
}

type UpdateCandidate = PlannedUpdate | DeferredUpdatePlan;

interface WorkspaceUpdateCollectionRequest extends WorkspaceUpdateNameSelection {
  readonly reinstall: boolean;
  readonly entries: ReadonlyArray<readonly [string, { readonly source?: string | undefined }]>;
  readonly releaseAgeEvaluation: ConfiguredReleaseAgePolicy;
}

type WorkspaceUpdateCollectorContext =
  | InstallStepRequirements
  | PackInstallRequirements
  | StepFailureConversion
  | Scope.Scope
  | RegistryClientFactory
  | FileSystem.FileSystem
  | Path.Path
  | DesiredStateReader
  | SettingsReader
  | WorkspaceLocation
  | WorkspaceCatalog
  | SourceHostProviders
  | HookManager
  | KnowledgeManager
  | McpServerManager
  | PackManager
  | RuleManager
  | SkillManager
  | SubagentManager;

/**
 * Name selector shared by every collector. `undefined` means "no selector was
 * given" and is distinct from an empty set, which selects nothing.
 */
interface WorkspaceUpdateNameSelection {
  readonly names: ReadonlySet<string> | undefined;
}

/** Every type a configured sweep advances entry by entry; Packs advance as groups. */
type WorkspaceEntryUpdatableType = Exclude<WorkspaceUpdatableType, "pack">;

interface WorkspaceUpdateCollector {
  readonly type: WorkspaceEntryUpdatableType;
  readonly collect: (
    selection: WorkspaceUpdateCollectionRequest,
    graph: DesiredStateGraph,
  ) => Effect.Effect<
    ReadonlyArray<UpdateCandidate>,
    ConfiguredUpdateFailure,
    WorkspaceUpdateCollectorContext
  >;
}

const hasConfiguredSource = <TEntry extends { readonly source?: string | undefined }>(
  entry: readonly [string, TEntry],
): entry is readonly [string, TEntry & { readonly source: string }] =>
  entry[1].source !== undefined;

export interface LegacySkillIndex {
  readonly name: string;
  readonly origin: string;
  readonly files: number;
}

/** Only a directly installed, unaliased selection has a replayable install
 * command. A Pack may contribute to either side of the proposed update. */
const legacySkillIndexes = (
  candidates: ReadonlyArray<UpdateCandidate>,
  accepted: ReturnType<typeof retainedPackageBindings>,
  prior: DesiredStateGraph,
  proposed: DesiredStateGraph,
): ReadonlyArray<LegacySkillIndex> => {
  const indexes = new Map<string, LegacySkillIndex>();
  const directory = LEGACY_WELL_KNOWN_INDEX_PATH.slice(0, -"/index.json".length);
  const legacyPaths = [directory, directory + "/", LEGACY_WELL_KNOWN_INDEX_PATH];
  for (const candidate of candidates) {
    const refs =
      "entries" in candidate
        ? candidate.entries.map(({ ref }) => ref)
        : candidate.steps.flatMap(proposedPackageRefs);
    for (const ref of refs) {
      if (ref.type !== "skill" || ref.refType !== "http" || ref.snapshot.format !== "files")
        continue;
      const { name, source } = ref;
      const { origin, href } = source.url;
      if (
        source.kind !== "index" ||
        source.entry !== name ||
        !legacyPaths.some((path) => href === origin + path)
      )
        continue;
      const packageKey = retainedPackageKeyForRef(ref);
      if (
        !accepted.some(
          (row) =>
            row.type === "skill" &&
            row.key === name &&
            row.entry.identity.name === name &&
            row.packageKey === packageKey,
        )
      )
        continue;
      const direct = (graph: DesiredStateGraph) =>
        graph.problems.length === 0 &&
        graph.nodes.some(
          (node) =>
            node.type === "skill" &&
            node.name === name &&
            node.enabled &&
            node.origins.length === 1 &&
            node.origins[0]?.type === "settings",
        );
      if (direct(prior) && direct(proposed))
        indexes.set(name, { name, origin, files: ref.snapshot.files.length });
    }
  }
  return [...indexes.values()];
};

export type WorkspaceUpdatePlanResult =
  | {
      readonly _tag: "NoConfiguredExtensions";
      readonly message: string;
    }
  | {
      readonly _tag: "WorkspaceUpdatePlan";
      readonly legacySkillIndexes: ReadonlyArray<LegacySkillIndex>;
      readonly plan: Plan<InstallStepRequirements>;
    };

const noConfiguredMessage = (type: Option.Option<WorkspaceUpdatableType>): string =>
  Option.match(type, {
    onNone: () => "No configured extensions.",
    onSome: (value) =>
      `No configured ${
        extensionTypePluralSentenceLabels[toInstallableExtensionTypePlural(value)]
      }.`,
  });

const flattenPlanSteps = (
  plan: Plan<InstallStepRequirements>,
): ReadonlyArray<PlannedJobStep<InstallStepRequirements>> => plan.jobs.flatMap((job) => job.steps);

const unchangedSelectionPlan = (
  subject: { readonly type: InstallableExtensionType; readonly name: string },
  message = `${subject.name} is workspace-sourced and unchanged`,
): Plan<InstallStepRequirements> => ({
  _tag: "Plan",
  name: "Keep configured selection",
  description: Option.some(message),
  jobs: [
    {
      concurrency: 1,
      steps: [
        {
          readiness: "ready",
          key: `${subject.type}:${subject.name}`,
          selectionOnly: true,
          proposal: "unchanged",
          message,
          subjects: [subject],
          label:
            subject.type === "mcp-server" ? subject.name : toTypedLabel(subject.type, subject.name),
          run: Effect.succeed({
            result: "success",
            disposition: "unchanged",
            message,
          } satisfies JobStepResult),
        },
      ],
    },
  ],
});

const workspacePlanningErrorPlan = (
  type: InstallableExtensionType,
  name: string,
  error: ConfiguredUpdateFailure,
  conversion: StepFailureConversionService,
): Plan<InstallStepRequirements> => {
  const failure = conversion.toStepFailure(error);
  return {
    _tag: "Plan",
    name: `Block configured ${type} update`,
    description: Option.some(`${name} could not be planned`),
    jobs: [
      {
        concurrency: 1,
        steps: [
          {
            key: `${type}:${name}:planning-error`,
            subjects: [{ type, name, unavailable: failure }],
            readiness: "error",
            label: toTypedLabel(type, name),
            failure,
            errorMessage: failure.detail,
          },
        ],
      },
    ],
  };
};

const plannedUpdate = (
  plan: Plan<InstallStepRequirements>,
  resolution?: Pick<PlannedUpdate, "holdbacks" | "bypasses">,
): PlannedUpdate => ({
  steps: flattenPlanSteps(plan),
  holdbacks: [...(resolution?.holdbacks ?? []), ...(plan.releaseAge?.holdbacks ?? [])],
  bypasses: [...(resolution?.bypasses ?? []), ...(plan.releaseAge?.bypasses ?? [])],
});

/** The source provenance an install artifact of `ref` reports, derived from the ref alone. */
const artifactSourceOf = (ref: ExtensionRef) =>
  ref.type === "skill" ? gitHostedSkillArtifactSource(ref) : undefined;

type ConfiguredUpdateResolution<TIntent> =
  | {
      readonly kind: "selected";
      readonly intent: TIntent;
      /** The resolved ref the intent installs and the range its declaration keeps. */
      readonly subject: {
        readonly ref: ExtensionRef;
        readonly versionRange: Option.Option<VersionRange>;
      };
      readonly holdbacks: ReadonlyArray<ReleaseAgeRecord>;
      readonly bypasses: ReadonlyArray<ReleaseAgeBypassRecord>;
      /** What held the selection below the newest release, one line per Pack. */
      readonly warnings: ReadonlyArray<string>;
    }
  | { readonly kind: "policy_held"; readonly holdbacks: ReadonlyArray<ReleaseAgeRecord> }
  | { readonly kind: "selector_held"; readonly message: string };

type CollectedPackResolution =
  | {
      readonly kind: "planned";
      readonly failedPack?: string;
      readonly collection: PlannedUpdate;
    }
  | {
      readonly kind: "resolved";
      readonly name: string;
      readonly resolution: ConfiguredUpdateResolution<PackInstallIntent>;
    };

/** One selected Pack advance, kept with the configured name that named it. */
interface SelectedPackAdvance {
  readonly name: string;
  readonly identity: string;
  readonly intent: PackInstallIntent;
}

const matchesRequestedType = (
  requestedType: Option.Option<WorkspaceUpdatableType>,
  candidate: WorkspaceUpdatableType,
): boolean =>
  Option.match(requestedType, {
    onNone: () => true,
    onSome: (value) => value === candidate,
  });

/**
 * What a configured entry its source no longer offers can do next. The
 * official AXM skill has a recovery no other extension has: the compatible
 * copy embedded in this executable.
 */
const configuredNotFoundSuggestions = (target: string) =>
  target === AXM_SKILL_FQN
    ? [
        {
          description: "Recover with the bundled AXM skill",
          invocation: {
            command: ["skills", "install"],
            arguments: [
              recoverySwitch("--bundled", true),
              recoveryPositional(publicRecoveryValue(AXM_SKILL_FQN)),
            ],
          },
        },
      ]
    : [{ description: "Verify the configured source or update axm.json." }];

/** Only the selected release contributes warnings, including on a current step. */
const withStepWarnings = (
  update: PlannedUpdate,
  warnings: ReadonlyArray<string>,
): PlannedUpdate => {
  if (warnings.length === 0) return update;
  const joined = warnings.join("; ");
  return {
    ...update,
    steps: update.steps.map((step) => {
      if (step.readiness === "error") return step;
      const run = Effect.map(step.run, (result): JobStepResult =>
        result.result === "error"
          ? result
          : {
              ...result,
              warnings: [...(result.warnings ?? []), ...warnings],
              message: result.message.length === 0 ? joined : `${result.message}; ${joined}`,
            },
      );
      return step.readiness === "warn"
        ? { ...step, run }
        : {
            ...step,
            run,
            message: step.message === undefined ? joined : `${step.message}; ${joined}`,
          };
    }),
  };
};

interface ConfiguredUpdateIntentArgs<T extends InstallableExtensionType, TIntent> {
  readonly reinstall: boolean;
  readonly type: T;
  readonly name: string;
  readonly source: string;
  readonly releaseAgeEvaluation: ConfiguredReleaseAgePolicy;
  /**
   * The effective constraint the Registry selects within, with the
   * contributors that intersect to it; the declared range is what is recorded.
   */
  readonly effective?: DesiredEffectiveConstraint;
  readonly makeIntent: (
    ref: Extract<ExtensionRef, { readonly type: T }>,
    versionRange: Option.Option<VersionRange>,
    reinstall: boolean,
  ) => TIntent;
}

const prepareUpdateIntent = <T extends InstallableExtensionType, TIntent>(
  args: ConfiguredUpdateIntentArgs<T, TIntent>,
): Effect.Effect<
  Effect.Effect<
    ConfiguredUpdateResolution<TIntent>,
    ConfiguredUpdateFailure,
    WorkspaceUpdateCollectorContext
  >,
  ConfiguredUpdateFailure,
  WorkspaceUpdateCollectorContext
> =>
  Effect.gen(function* () {
    const accepted = args.reinstall
      ? yield* acceptedConfiguredResolution({
          type: args.type,
          name: args.name,
          forceCanonical: true,
        })
      : Option.none();
    if (Option.isSome(accepted) && accepted.value.ref.refType !== "registry") {
      return { ready: accepted.value };
    }
    const acceptedRegistry = Option.flatMap(accepted, ({ ref }) =>
      ref.refType === "registry" ? Option.some(ref) : Option.none(),
    );
    const selectionRange = Option.isSome(acceptedRegistry)
      ? Option.some(decodeVersionRangeSync(acceptedRegistry.value.version))
      : args.effective?.range;
    const declaredSource = yield* classifyConfiguredSource(args.name, args.source, args.type);
    const acceptedSource =
      !args.reinstall && (declaredSource.type === "git" || declaredSource.type === "http")
        ? Option.getOrUndefined(yield* acceptedResolutionRef({ type: args.type, name: args.name }))
        : undefined;
    let fallback = Effect.suspend(() =>
      resolveConfiguredEntry({
        type: args.type,
        name: args.name,
        source: args.source,
        releaseAgeEvaluation: args.releaseAgeEvaluation,
        selectionRange: args.effective?.range,
        classifiedSource: declaredSource,
        acceptedHttpSkill:
          args.type === "skill" &&
          acceptedSource?.refType === "http" &&
          acceptedSource.type === "skill"
            ? acceptedSource
            : undefined,
      }),
    );
    if (!args.reinstall && declaredSource.type === "git") {
      const gitSource = declaredSource;
      const selector = Option.getOrUndefined(gitSource.ref);
      if (selector !== undefined || acceptedSource?.refType === "git-hosted") {
        const remote = yield* listRemoteRefs(gitSource.url.href);
        const assessment = assessGitSelector(selector, remote);
        if (
          assessment.kind === "branch" &&
          acceptedSource?.refType === "git-hosted" &&
          acceptedSource.gitCommitSha === assessment.commit &&
          gitDeclarationContains(gitSource, acceptedSource.source)
        ) {
          // The accepted package already names this exact commit.
          return { ready: { ref: acceptedSource, versionRange: Option.none<VersionRange>() } };
        }
        if (assessment.kind === "branch")
          fallback = yield* atAdvertisedGitRevision(gitSource, assessment.commit, fallback);
        if (assessment.kind === "tag" || assessment.kind === "commit") {
          if (
            acceptedSource?.refType === "git-hosted" &&
            acceptedSource.type === args.type &&
            gitDeclarationContains(gitSource, acceptedSource.source)
          ) {
            const newer = assessment.kind === "tag" ? assessment.newerTag : undefined;
            return {
              held:
                newer === undefined
                  ? `${args.name} is pinned to Git ${assessment.kind} ${selector} and is unchanged`
                  : `${args.name} is pinned to Git tag ${selector}; newer tag ${newer} is available`,
            };
          }
        }
      }
    }

    const resolveRegistry = yield* prepareConfiguredRegistryEntry(
      args.name,
      args.source,
      args.type,
      args.releaseAgeEvaluation,
      selectionRange,
      declaredSource,
    );
    return { resolveRegistry, fallback, acceptedRegistry };
  }).pipe(
    Effect.map((prepared) => {
      const select = (
        origin: "Accepted" | "Configured",
        { ref, versionRange, releaseAge }: ResolvedConfiguredEntry<ExtensionRef>,
      ) => {
        if (!isExtensionRefOfType(ref, args.type))
          return installRefused({
            category: "internal",
            detail: `${origin} ${args.type} resolution returned ${ref.type}`,
          });
        return Effect.succeed({
          kind: "selected",
          intent: args.makeIntent(ref, versionRange, args.reinstall),
          subject: { ref, versionRange },
          holdbacks: releaseAge?.holdbacks ?? [],
          bypasses: releaseAge?.bypasses ?? [],
          warnings: [],
        } as const);
      };
      if (prepared.ready !== undefined) return select("Accepted", prepared.ready);
      if (prepared.held !== undefined)
        return Effect.succeed({ kind: "selector_held", message: prepared.held } as const);
      const { resolveRegistry, fallback, acceptedRegistry } = prepared;
      return Effect.gen(function* () {
        const registryResolution = yield* resolveRegistry;
        if (Option.isSome(registryResolution)) {
          const resolution = registryResolution.value;
          if (resolution.kind === "not_found") {
            return yield* installRefused({
              category: "not_found",
              detail: `Configured extension "${resolution.target}" could not be found in its source`,
              suggestions: configuredNotFoundSuggestions(resolution.target),
            });
          }
          if (resolution.kind === "version_unsatisfied") {
            return yield* installRefused({
              category: "conflict",
              title: "No compatible version",
              detail: `${resolution.target} has no visible version satisfying ${resolution.requestedRange}`,
            });
          }
          const subject = {
            target: resolution.target,
            requestedRange: Option.getOrUndefined(resolution.versionRange),
            currentVersion: resolution.acceptedVersion,
          };
          if (resolution.kind === "policy_held") {
            return {
              kind: "policy_held",
              holdbacks: [releaseAgeRecord(subject, resolution.candidate)],
            } as const;
          }
          if (Option.isSome(acceptedRegistry)) {
            yield* requireAcceptedRegistryContent(acceptedRegistry.value, resolution.ref);
          }
          return {
            ...(yield* select("Configured", resolution)),
            ...releaseAgeRecords(subject, resolution),
            warnings:
              resolution.newestVisible === undefined
                ? []
                : heldBackReleaseWarnings({
                    subject: resolution.target,
                    latestVersion: resolution.newestVisible,
                    selectedVersion: resolution.ref.version,
                    contributors: args.effective?.contributors ?? [],
                  }),
          } as const;
        }
        const resolved = yield* fallback;
        return yield* select("Configured", resolved);
      });
    }),
  );

const resolveUpdateIntent = <T extends InstallableExtensionType, TIntent>(
  args: ConfiguredUpdateIntentArgs<T, TIntent>,
) => prepareUpdateIntent(args).pipe(Effect.flatten);

/** An advancing path, Git or HTTP selection must use the selected bytes. */
const reacquiresContent = (ref: ExtensionRef): boolean => ref.refType !== "registry";

/** Each kind turns the selected ref into its own install intent and plan. */
interface EntryUpdateKind<T extends InstallableExtensionType, TIntent, RPlan> {
  readonly makeIntent: ConfiguredUpdateIntentArgs<T, TIntent>["makeIntent"];
  readonly plan: (
    intent: TIntent,
  ) => Effect.Effect<Plan<InstallStepRequirements>, ConfiguredUpdateFailure, RPlan>;
}

const resolveMcpServerIntent = (
  graph: DesiredStateGraph,
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  effective: DesiredEffectiveConstraint,
  reinstall: boolean,
) =>
  Effect.gen(function* () {
    const resolution = yield* resolveUpdateIntent({
      type: "mcp-server",
      name,
      source,
      releaseAgeEvaluation,
      effective,
      reinstall,
      makeIntent: (ref, versionRange) =>
        ({
          ref,
          localName: decodeExtensionNameSync(name),
          versionRange,
          force: reinstall || reacquiresContent(ref),
        }) satisfies Omit<McpServerInstallIntent, "sourceKey">,
    });
    if (resolution.kind !== "selected") return resolution;
    const conversion = yield* StepFailureConversion;
    const sourceKey = yield* settleMcpSourceIdentityFor(
      graph,
      resolution.intent.ref,
      resolution.intent.localName,
    ).pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "conflict",
          detail: conversion.toStepFailure(cause).detail,
          cause,
        }),
      ),
    );
    return {
      ...resolution,
      intent: { ...resolution.intent, sourceKey },
    } satisfies ConfiguredUpdateResolution<McpServerInstallIntent>;
  });

const preparePackRef = (
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  reinstall: boolean,
) =>
  Effect.gen(function* () {
    const evaluation = yield* releaseAgeEvaluation.read;
    return yield* prepareUpdateIntent({
      type: "pack",
      reinstall,
      name,
      source,
      releaseAgeEvaluation,
      makeIntent: (ref, versionRange) =>
        ({
          packToInstall: ref,
          forceCanonical: reinstall,
          ...(reinstall ? { dependencyResolver: acceptedPackDependencyResolver(evaluation) } : {}),
          versionRange,
          releaseAgeEvaluation: evaluation,
          heldRelease: WORKSPACE_UPDATE_HELD_RELEASE_POLICY,
        }) satisfies PackInstallIntent,
    });
  });

/** Only a change or a shared package transition needs an install plan. */
const collectResolvedPlan = <TIntent, RResolution, RPlan extends WorkspaceUpdateCollectorContext>(
  resolution: Effect.Effect<
    ConfiguredUpdateResolution<TIntent>,
    ConfiguredUpdateFailure,
    RResolution
  >,
  buildPlan: (
    intent: TIntent,
  ) => Effect.Effect<Plan<InstallStepRequirements>, ConfiguredUpdateFailure, RPlan>,
  onError: (error: ConfiguredUpdateFailure) => Plan<InstallStepRequirements>,
  subject: { readonly type: InstallableExtensionType; readonly name: string },
  reinstall: boolean,
) => {
  // One entry that cannot be planned is a blocked unit, not a failed sweep:
  // the other configured entries still have an advance to report. A
  // configuration that cannot be read is not one entry's condition, so it
  // stops the sweep instead of blocking every unit in turn.
  const blockOnFailure = <A, R>(
    collection: Effect.Effect<A, ConfiguredUpdateFailure, R>,
    resolution?: Pick<PlannedUpdate, "holdbacks" | "bypasses">,
  ) =>
    collection.pipe(
      Effect.catch((error) =>
        error._tag === "ConfigError"
          ? Effect.fail(error)
          : Effect.succeed(plannedUpdate(onError(error), resolution)),
      ),
    );
  const planned = (resolved: Extract<ConfiguredUpdateResolution<TIntent>, { kind: "selected" }>) =>
    buildPlan(resolved.intent).pipe(
      Effect.map((plan) => withStepWarnings(plannedUpdate(plan, resolved), resolved.warnings)),
    );
  const deferOrPlan = (
    resolved: Extract<ConfiguredUpdateResolution<TIntent>, { kind: "selected" }>,
  ) =>
    Effect.gen(function* () {
      if (reinstall) return yield* planned(resolved);
      const { ref, versionRange } = resolved.subject;
      const entry = yield* unchangedResolution({
        ref,
        declaration: { name: subject.name, versionRange },
      });
      if (Option.isNone(entry)) return yield* planned(resolved);
      const source = artifactSourceOf(ref);
      return {
        entries: [entry.value],
        plan: blockOnFailure(planned(resolved), resolved),
        keep: () =>
          withStepWarnings(
            {
              steps: [buildUnchangedUpdateStep(entry.value, source)],
              holdbacks: resolved.holdbacks,
              bypasses: resolved.bypasses,
            },
            resolved.warnings,
          ),
      } satisfies DeferredUpdatePlan;
    });
  return blockOnFailure(
    resolution.pipe(
      Effect.flatMap(
        (
          resolved,
        ): Effect.Effect<
          UpdateCandidate,
          ConfiguredUpdateFailure,
          WorkspaceUpdateCollectorContext
        > =>
          resolved.kind === "policy_held"
            ? Effect.succeed<PlannedUpdate>({
                steps: [],
                holdbacks: resolved.holdbacks,
                bypasses: [],
              })
            : resolved.kind === "selector_held"
              ? Effect.succeed(plannedUpdate(unchangedSelectionPlan(subject, resolved.message)))
              : deferOrPlan(resolved),
      ),
    ),
  );
};

/**
 * Plan one configured entry within the effective constraint the graph
 * intersects from every contributor to it, or block the entry on the
 * conflict that constraint reports.
 */
const withinEffectiveConstraint = <E, R>(
  graph: DesiredStateGraph,
  type: WorkspaceEntryUpdatableType,
  name: string,
  plan: (effective: DesiredEffectiveConstraint) => Effect.Effect<UpdateCandidate, E, R>,
): Effect.Effect<UpdateCandidate, E, R> => {
  const effective = effectiveDesiredConstraint(graph, { type, name });
  return Result.isFailure(effective)
    ? Effect.succeed(
        plannedUpdate(
          configuredEntryConstraintBlockPlan({
            operation: "update",
            type,
            name,
            conflict: effective.failure,
          }),
        ),
      )
    : plan(effective.success);
};

/**
 * Collect the update plans for every selected, acquiring entry of one kind:
 * a workspace-sourced entry is reported unchanged, and every other entry is
 * resolved and planned within the effective constraint the graph intersects.
 */
const collectEntryPlans =
  <
    T extends Exclude<WorkspaceEntryUpdatableType, "mcp-server">,
    TIntent,
    RPlan extends WorkspaceUpdateCollectorContext,
  >(
    type: T,
    kind: EntryUpdateKind<T, TIntent, RPlan>,
  ) =>
  (selection: WorkspaceUpdateCollectionRequest, graph: DesiredStateGraph) =>
    Effect.gen(function* () {
      const conversion = yield* StepFailureConversion;
      const entries = selection.entries.filter(hasConfiguredSource);
      return yield* Effect.forEach(
        entries,
        ([name, entry]) =>
          isWorkspaceSourceLocator(entry.source)
            ? Effect.succeed(plannedUpdate(unchangedSelectionPlan({ type, name })))
            : withinEffectiveConstraint(graph, type, name, (effective) =>
                collectResolvedPlan(
                  resolveUpdateIntent({
                    type,
                    name,
                    source: entry.source,
                    releaseAgeEvaluation: selection.releaseAgeEvaluation,
                    effective,
                    reinstall: selection.reinstall,
                    makeIntent: kind.makeIntent,
                  }),
                  kind.plan,
                  (error) => workspacePlanningErrorPlan(type, name, error, conversion),
                  { type, name },
                  selection.reinstall,
                ),
              ),
        { concurrency: 16 },
      );
    });

const collectMcpServerPlans = (
  selection: WorkspaceUpdateCollectionRequest,
  graph: DesiredStateGraph,
) =>
  Effect.gen(function* () {
    const conversion = yield* StepFailureConversion;
    const seenSourceClosures = new Set<string>();
    const entries = selection.entries.flatMap((entry): ReadonlyArray<typeof entry> => {
      const [name, configuredEntry] = entry;
      const desired = graph.nodes.find((node) => node.type === "mcp-server" && node.name === name);
      if (
        configuredEntry.source === undefined ||
        isWorkspaceSourceLocator(configuredEntry.source) ||
        desired === undefined ||
        !isSourcedDesiredExtension(desired)
      ) {
        return [entry];
      }
      // Every local connection to one source shares one resolution, so the
      // closure advances once, through its first connection. A source not yet
      // bound or accepted has no closure to share.
      const sourceKey = desiredMcpSourceKey(desired.identity);
      if (Option.isNone(sourceKey)) return [entry];
      if (seenSourceClosures.has(sourceKey.value)) return [];
      seenSourceClosures.add(sourceKey.value);
      return [entry];
    });

    return yield* Effect.forEach(
      entries,
      ([name, { source }]) =>
        source === undefined
          ? Effect.succeed(plannedUpdate(inlineMcpNotApplicablePlan(name)))
          : isWorkspaceSourceLocator(source)
            ? Effect.succeed(plannedUpdate(unchangedSelectionPlan({ type: "mcp-server", name })))
            : withinEffectiveConstraint(graph, "mcp-server", name, (effective) =>
                collectResolvedPlan(
                  resolveMcpServerIntent(
                    graph,
                    name,
                    source,
                    selection.releaseAgeEvaluation,
                    effective,
                    selection.reinstall,
                  ),
                  (intent) => planMcpServerInstall(intent),
                  (error) => workspacePlanningErrorPlan("mcp-server", name, error, conversion),
                  { type: "mcp-server", name },
                  selection.reinstall,
                ),
              ),
      { concurrency: 16 },
    );
  });

/** What refuses a Pack candidate while its update group is prepared. */
type PackCandidateFailure = Parameters<StepFailureConversionService["toStepFailure"]>[0];

/** The plan that reports a Pack candidate its update group's preparation refused. */
const rejectedPackCandidatePlan = (
  advance: SelectedPackAdvance,
  error: PackCandidateFailure,
  conversion: StepFailureConversionService,
): Plan<InstallStepRequirements> => {
  const failure = conversion.toStepFailure(error);
  return {
    _tag: "Plan",
    name: `Block Pack candidate ${advance.name}`,
    description: Option.none(),
    jobs: [
      {
        concurrency: 1,
        steps: [
          {
            key: `pack:${advance.name}:planning-error`,
            subjects: [{ type: "pack", name: advance.name, unavailable: failure }],
            readiness: "error",
            label: toTypedLabel("pack", advance.name),
            errorMessage: `Rejected candidate ${advance.identity}@${advance.intent.packToInstall.version} during preparation: ${error instanceof PackDependencyMissing ? `Dependency ${error.dependencyTarget} was not found` : error instanceof PackDependencyUnsatisfied ? `Dependency ${error.dependencyTarget} has no visible version satisfying ${error.constraint}` : failure.detail}. This group's accepted state is unchanged; inspect the named dependency and preview the targeted update after correcting its source or constraint.`,
          },
        ],
      },
    ],
  };
};

/** Resolve Packs together so changes and refusals follow shared dependencies. */
const collectPackPlans = (selection: WorkspaceUpdateCollectionRequest) =>
  Effect.gen(function* () {
    const conversion = yield* StepFailureConversion;
    const entries = selection.entries.filter(hasConfiguredSource);

    const requestBudget = yield* Effect.serviceOption(OperationRequestBudget);
    const prepared = yield* Effect.forEach(
      entries,
      ([name, entry]): Effect.Effect<
        Effect.Effect<CollectedPackResolution, Config.ConfigError, WorkspaceUpdateCollectorContext>,
        never,
        WorkspaceUpdateCollectorContext
      > =>
        isWorkspaceSourceLocator(entry.source)
          ? Effect.succeed(
              Effect.succeed({
                kind: "planned",
                collection: plannedUpdate(unchangedSelectionPlan({ type: "pack", name })),
              } satisfies CollectedPackResolution),
            )
          : preparePackRef(
              name,
              entry.source,
              selection.releaseAgeEvaluation,
              selection.reinstall,
            ).pipe(
              Effect.result,
              Effect.map((resolve) =>
                Effect.fromResult(resolve).pipe(
                  Effect.flatten,
                  Effect.map((resolution) =>
                    resolution.kind === "selector_held"
                      ? ({
                          kind: "planned",
                          collection: plannedUpdate(
                            unchangedSelectionPlan({ type: "pack", name }, resolution.message),
                          ),
                        } satisfies CollectedPackResolution)
                      : ({
                          kind: "resolved",
                          name,
                          resolution,
                        } satisfies CollectedPackResolution),
                  ),
                  Effect.catch((error) =>
                    error._tag === "ConfigError"
                      ? Effect.fail(error)
                      : Effect.succeed({
                          kind: "planned",
                          failedPack: name,
                          collection: plannedUpdate(
                            workspacePlanningErrorPlan("pack", name, error, conversion),
                          ),
                        } satisfies CollectedPackResolution),
                  ),
                ),
              ),
            ),
      { concurrency: Option.isSome(requestBudget) ? requestBudget.value.capacity : 1 },
    );
    const resolved = yield* Effect.all(prepared, {
      concurrency: Option.isSome(requestBudget) ? requestBudget.value.capacity : 1,
    });

    const selected: ReadonlyArray<SelectedPackAdvance> = resolved.flatMap((item) =>
      item.kind === "resolved" && item.resolution.kind === "selected"
        ? [
            {
              name: item.name,
              identity: `${item.resolution.intent.packToInstall.owner}/packs/${item.resolution.intent.packToInstall.pack.name}`,
              intent: item.resolution.intent,
            },
          ]
        : [],
    );
    const prospectivePacks = selected.map(({ intent }) => intent.packToInstall);
    const graph = yield* readProposedGraph(prospectivePacks);
    // Packs that share a member settle together; packs that share none are
    // independent, so one group's refusal leaves the others free to commit.
    const acceptedGraph = yield* readProposedGraph([]);
    const groups = packUpdateGroups({
      graph,
      acceptedGraph,
      prospectivePacks,
      ...(selection.names === undefined ? {} : { selectedNames: selection.names }),
    });
    const resolvedHoldbacks = resolved.flatMap((item) =>
      item.kind === "resolved" && item.resolution.kind !== "selector_held"
        ? item.resolution.holdbacks
        : item.kind === "planned"
          ? item.collection.holdbacks
          : [],
    );
    const resolvedBypasses = resolved.flatMap((item) =>
      item.kind === "resolved" && item.resolution.kind === "selected"
        ? item.resolution.bypasses
        : item.kind === "planned"
          ? item.collection.bypasses
          : [],
    );

    const blockedGroups = groups.filter((group) => group.problems.length > 0);
    const blockedIdentities = new Set(blockedGroups.flatMap((group) => group.packIdentities));
    const blockPlans = blockedGroups.map((group) => {
      const prevented = selected.filter((advance) =>
        group.packIdentities.includes(advance.identity),
      );
      return configuredPackConstraintBlockPlan({
        operation: "update",
        problems: group.problems,
        blockedPacks: prevented,
      });
    });

    const refusedPreparationPacks = new Set(
      blockedGroups
        .filter((group) => group.problems.some((problem) => problem.type !== "constraint-conflict"))
        .flatMap((group) => group.packIdentities),
    );
    let readyAdvances = selected.filter((advance) => !blockedIdentities.has(advance.identity));
    let readyGraph = graph;
    let selectedPlans: ReadonlyArray<UpdateCandidate> = [];
    /** The Packs planned together with `identity`: its update group. */
    const groupOf = (identity: string): ReadonlyArray<string> =>
      groups.find((group) => group.packIdentities.includes(identity))?.packIdentities ?? [identity];
    // Preparation is read-only. If a candidate fails, discard its entire
    // connected group and rebuild aggregate outputs using that group's accepted
    // manifests. Never publish projections prepared with a rejected candidate.
    while (true) {
      readyGraph = yield* readProposedGraph(
        readyAdvances.map(({ intent }) => intent.packToInstall),
      );
      const selections = yield* Effect.forEach(
        readyAdvances,
        (advance) =>
          selectPackGraph({ ...advance.intent, desiredGraph: readyGraph }).pipe(
            Effect.result,
            Effect.map((result) => ({ advance, result })),
          ),
        { concurrency: 16 },
      );
      const failed = new Map<string, Plan<InstallStepRequirements>>();
      const reject = (identity: string, error: PackCandidateFailure) => {
        const group = groupOf(identity);
        for (const advance of readyAdvances) {
          if (advance.identity !== identity && !group.includes(advance.identity)) continue;
          refusedPreparationPacks.add(advance.identity);
          for (const member of group) refusedPreparationPacks.add(member);
          failed.set(advance.identity, rejectedPackCandidatePlan(advance, error, conversion));
        }
      };
      for (const { advance, result } of selections) {
        if (Result.isFailure(result)) reject(advance.identity, result.failure);
      }
      if (failed.size === 0) {
        const projectionRefs = selections.flatMap(({ result }) =>
          Result.isSuccess(result) && result.success.kind === "selected" ? result.success.refs : [],
        );
        const graphPlanned = readyGraph;
        const unchangedPackPlans = new Map(
          (yield* Effect.forEach(
            selections,
            ({ advance, result }) =>
              Result.isSuccess(result)
                ? planUnchangedPack({
                    intent: advance.intent,
                    selection: result.success,
                  }).pipe(
                    Effect.map(
                      Option.match({
                        onNone: () => [],
                        onSome: (unchanged) => [[advance.identity, unchanged] as const],
                      }),
                    ),
                  )
                : Effect.succeed([]),
            { concurrency: 16 },
          )).flat(),
        );
        // Packs sharing a member can use selection-only steps only when the
        // entire group is unchanged. Otherwise they need a joint plan.
        const groupIsUnchanged = (identity: string) =>
          groupOf(identity).every(
            (member) =>
              unchangedPackPlans.has(member) ||
              !readyAdvances.some((advance) => advance.identity === member),
          );
        const plans = yield* Effect.forEach(
          selections,
          ({ advance, result }) =>
            Effect.gen(function* () {
              if (Result.isFailure(result)) return undefined;
              const planned = planPackInstall({
                ...advance.intent,
                desiredGraph: graphPlanned,
                selectedUpdate: result.success,
                projectionRefs,
              }).pipe(Effect.result);
              const unchanged = unchangedPackPlans.get(advance.identity);
              if (unchanged === undefined || !groupIsUnchanged(advance.identity))
                return { advance, planned: yield* planned };
              return {
                advance,
                current: unchanged,
                plan: planned,
                evidence: result.success.kind === "selected" ? result.success : undefined,
              };
            }),
          { concurrency: 16 },
        );
        for (const plan of plans) {
          if (plan?.planned !== undefined && Result.isFailure(plan.planned)) {
            // A missing shared instruction route is a workspace precondition,
            // not a rejected candidate. Preserve its scope-specific recovery.
            if (plan.planned.failure.cause instanceof InstructionMaintenanceFailed)
              return yield* plan.planned.failure;
            reject(plan.advance.identity, plan.planned.failure);
          }
        }
        if (failed.size === 0) {
          const candidates = new Map<string, UpdateCandidate>();
          const current = plans.flatMap((plan) => {
            if (plan?.current !== undefined) return [plan];
            if (plan?.planned !== undefined && Result.isSuccess(plan.planned))
              candidates.set(plan.advance.identity, plannedUpdate(plan.planned.success));
            return [];
          });
          for (const group of groups) {
            const members = current.filter(({ advance }) =>
              group.packIdentities.includes(advance.identity),
            );
            if (members.length === 0) continue;
            const groupPackages = members.flatMap(({ current }) =>
              current.entries.map((entry) => entry.packageKey),
            );
            // One full preparation per group in this graph. Keep each Pack's
            // position even when another group occurs between two members.
            const prepare = yield* Effect.cached(
              Effect.gen(function* () {
                const results = yield* Effect.forEach(members, ({ plan }) => plan, {
                  concurrency: 16,
                });
                const refusal = results.find(Result.isFailure);
                if (refusal?.failure.cause instanceof InstructionMaintenanceFailed)
                  return yield* refusal.failure;
                return members.map(({ advance, evidence }, index) =>
                  refusal === undefined
                    ? plannedUpdate(Result.getOrThrow(Arr.getUnsafe(results, index)))
                    : plannedUpdate(
                        rejectedPackCandidatePlan(advance, refusal.failure, conversion),
                        evidence,
                      ),
                );
              }),
            );
            for (const [index, { advance, current }] of members.entries()) {
              candidates.set(advance.identity, {
                entries: current.entries,
                groupPackages,
                keep: () => plannedUpdate(current.keep()),
                plan: prepare.pipe(Effect.map((results) => Arr.getUnsafe(results, index))),
              });
            }
          }
          selectedPlans = readyAdvances.map(({ identity }) => {
            const candidate = candidates.get(identity);
            if (candidate === undefined) throw new Error("Missing Pack update candidate");
            return candidate;
          });
        }
      }
      if (failed.size === 0) break;
      // A rejected group still evaluated its selected members. Only retain
      // decisions for groups leaving this loop. Survivors will be reselected.
      for (const { advance, result } of selections) {
        if (
          failed.has(advance.identity) &&
          Result.isSuccess(result) &&
          result.success.kind === "selected"
        ) {
          resolvedHoldbacks.push(...result.success.holdbacks);
          resolvedBypasses.push(...result.success.bypasses);
        }
      }
      blockPlans.push(...failed.values());
      readyAdvances = readyAdvances.filter((advance) => !failed.has(advance.identity));
    }
    const plannedCollections = resolved.flatMap((item) =>
      item.kind === "planned" ? [item.collection] : [],
    );
    const failedNames = new Set(
      resolved.flatMap((item) =>
        item.kind === "planned" && item.failedPack !== undefined ? [item.failedPack] : [],
      ),
    );
    const unavailablePacks = new Set(
      acceptedGraph.packMembership
        .filter((pack) => failedNames.has(pack.settingsName))
        .map((pack) => pack.pack),
    );
    const blockedMembers = [...graph.nodes, ...acceptedGraph.nodes].flatMap((node) =>
      node.type === "pack"
        ? []
        : node.origins.some(
              (origin) => origin.type === "pack" && refusedPreparationPacks.has(origin.pack.fqn),
            )
          ? [{ type: node.type, name: node.name }]
          : [],
    );
    return {
      unavailablePacks,
      blockedMembers,
      graph: {
        ...readyGraph,
        problems: [
          ...readyGraph.problems,
          ...graph.problems.filter(
            (problem) =>
              problem.type === "constraint-conflict" &&
              !readyGraph.problems.some(
                (ready) =>
                  ready.type === "constraint-conflict" &&
                  ready.extensionType === problem.extensionType &&
                  ready.name === problem.name,
              ),
          ),
        ],
      },
      candidates: [
        {
          steps: [
            ...plannedCollections.flatMap((collection) => collection.steps),
            ...blockPlans.flatMap(flattenPlanSteps),
          ],
          // A Pack held without a step still contributes its resolution evidence.
          holdbacks: resolvedHoldbacks,
          bypasses: resolvedBypasses,
        },
        ...selectedPlans,
      ],
    };
  });

// Total over every entry type: a missing key is a compile error, so a type can
// never again be silently dropped from workspace update.
const makeWorkspaceUpdateCollectors = (): ReadonlyArray<WorkspaceUpdateCollector> => {
  const collectorsByType = {
    skill: collectEntryPlans("skill", {
      makeIntent: (ref, versionRange, reinstall) =>
        ({
          skillsToInstall: [{ ref, versionRange }],
          force: reinstall || reacquiresContent(ref),
        }) satisfies SkillInstallIntent,
      plan: planSkillInstall,
    }),
    subagent: collectEntryPlans("subagent", {
      makeIntent: (ref, versionRange, reinstall) =>
        ({
          subagentsToInstall: [{ ref, versionRange }],
          force: reinstall || reacquiresContent(ref),
        }) satisfies SubagentInstallIntent,
      plan: planSubagentInstall,
    }),
    rule: collectEntryPlans("rule", {
      makeIntent: (ref, versionRange) =>
        ({ refs: [{ ref, versionRange }] }) satisfies RuleInstallIntent,
      plan: planRuleInstall,
    }),
    hook: collectEntryPlans("hook", {
      makeIntent: (ref, versionRange) =>
        ({ refs: [{ ref, versionRange }] }) satisfies HookInstallIntent,
      plan: planHookInstall,
    }),
    knowledge: collectEntryPlans("knowledge", {
      makeIntent: (ref, versionRange) =>
        ({ refs: [{ ref, versionRange }] }) satisfies KnowledgeInstallIntent,
      plan: planKnowledgeInstall,
    }),
    "mcp-server": collectMcpServerPlans,
  } satisfies Record<WorkspaceEntryUpdatableType, WorkspaceUpdateCollector["collect"]>;

  return installableExtensionTypes.flatMap((type) =>
    type === "pack" ? [] : [{ type, collect: collectorsByType[type] }],
  );
};

const collectorUnit = (type: WorkspaceUpdatableType) => ({
  id: `configured-update:${type}`,
  label: `configured ${extensionTypePluralSentenceLabels[toInstallableExtensionTypePlural(type)]}`,
});

export const updatePresentation = (type?: WorkspaceUpdatableType) =>
  operationPresentation(
    {
      imperative: "update",
      past: "Updated",
      gerund: "Updating",
      unchanged: "Nothing to update",
    },
    type,
  );

export const makeWorkspaceUpdatePlan = (
  name: string,
  description: Option.Option<string>,
  steps: ReadonlyArray<PlannedJobStep<InstallStepRequirements>>,
  type: Option.Option<WorkspaceUpdatableType>,
  releaseAge: Plan<InstallStepRequirements>["releaseAge"],
): Plan<InstallStepRequirements> => ({
  _tag: "Plan",
  name,
  description,
  executionCapabilities: WORKSPACE_UPDATE_EXECUTION_CAPABILITIES,
  presentation: updatePresentation(Option.getOrUndefined(type)),
  jobs: [{ concurrency: 1 as const, executionPolicy: "best-effort", steps }],
  ...(releaseAge === undefined ? {} : { releaseAge }),
});

/** What a configured sweep asks for: a type filter and an optional selection. */
export interface WorkspaceUpdatePlanRequest {
  readonly reinstall?: boolean;
  readonly type: Option.Option<WorkspaceUpdatableType>;
  readonly planName: string;
  readonly planDescription: Option.Option<string>;
  /** Installed names the caller's selector resolved to; omit to update all. */
  readonly names?: ReadonlyArray<string>;
}

const sweepConfiguredEntries = Effect.fnUntraced(function* (args: WorkspaceUpdatePlanRequest) {
  const releaseAgeEvaluation = yield* makeConfiguredReleaseAgePolicy();
  const accepted = retainedPackageBindings(yield* LockfileReader.lockfile);
  const priorGraph = yield* DesiredStateReader.graph;
  const components = accepted.flatMap((binding) => {
    const nodes = priorGraph.nodes.filter(
      (node) =>
        node.type === binding.type && Option.getOrUndefined(acceptedRowKey(node)) === binding.key,
    );
    const names = nodes.length > 0 ? nodes.map((node) => node.name) : [binding.key];
    return names.map((name) => ({ type: binding.type, name, packageKey: binding.packageKey }));
  });
  const requestedNames = args.names === undefined ? undefined : new Set(args.names);
  const selectedPackages = new Set(
    components
      .filter(
        ({ type, name }) =>
          matchesRequestedType(args.type, type) &&
          (requestedNames === undefined || requestedNames.has(name)) &&
          priorGraph.nodes.some((node) => node.type === type && node.name === name && node.enabled),
      )
      .map((binding) => binding.packageKey),
  );
  const settings = yield* SettingsReader;
  const selectionFor = (type: WorkspaceUpdatableType) =>
    Effect.gen(function* () {
      const retainedNames = new Set(
        components
          .filter((binding) => binding.type === type && selectedPackages.has(binding.packageKey))
          .map((binding) => binding.name),
      );
      const names = matchesRequestedType(args.type, type)
        ? requestedNames === undefined
          ? undefined
          : new Set([...requestedNames, ...retainedNames])
        : retainedNames;
      return {
        names,
        entries: acquisitionConfiguredEntries(yield* settings.entries(type), retainedNames).filter(
          ([name]) => names === undefined || names.has(name),
        ),
        releaseAgeEvaluation,
        reinstall: args.reinstall === true,
      } satisfies WorkspaceUpdateCollectionRequest;
    });
  const selectedType = (type: WorkspaceUpdatableType) =>
    matchesRequestedType(args.type, type) ||
    accepted.some((binding) => binding.type === type && selectedPackages.has(binding.packageKey));
  const selections = new Map(
    yield* Effect.forEach(installableExtensionTypes.filter(selectedType), (type) =>
      selectionFor(type).pipe(Effect.map((selection) => [type, selection] as const)),
    ),
  );
  const declarations = [...selections].flatMap(([type, selection]) =>
    selection.entries
      .filter(hasConfiguredSource)
      .map(([name, entry]) => ({ type, name, source: entry.source })),
  );
  yield* observeDeclaredRegistrySelections(declarations);
  const packSelection = selections.get("pack");
  // Pack advances resolve first: their proposed manifests are part of the one
  // graph every configured entry advances within.
  const packs =
    packSelection !== undefined
      ? yield* observeUnit(collectorUnit("pack"), collectPackPlans(packSelection))
      : undefined;
  const graph = packs?.graph ?? (yield* readProposedGraph([]));
  const entryCollections = new Map<WorkspaceUpdatableType, ReadonlyArray<UpdateCandidate>>();
  for (const { type, collect } of makeWorkspaceUpdateCollectors()) {
    const selection = selections.get(type);
    if (selection === undefined) continue;
    const blockedNames = new Set(
      (packs?.blockedMembers ?? [])
        .filter(
          (member) =>
            member.type === type &&
            (selection.names === undefined || selection.names.has(member.name)),
        )
        .map(({ name }) => name),
    );
    const collected = yield* observeUnit(
      collectorUnit(type),
      collect(
        { ...selection, entries: selection.entries.filter(([name]) => !blockedNames.has(name)) },
        graph,
      ),
    );
    entryCollections.set(type, [
      ...collected,
      ...[...blockedNames].map((name) =>
        plannedUpdate({
          _tag: "Plan",
          name: `Block member ${name}`,
          description: Option.none(),
          jobs: [
            {
              concurrency: 1,
              steps: [
                {
                  key: `${type}:${name}:pack-preparation`,
                  subjects: [{ type, name }],
                  readiness: "error",
                  label: toTypedLabel(type, name),
                  errorMessage: `Preserved ${type}:${name} because a Pack sharing it failed preparation; inspect the Pack candidate refusal.`,
                },
              ],
            },
          ],
        }),
      ),
    ]);
  }
  const candidates = installableExtensionTypes.flatMap(
    (type) => (type === "pack" ? packs?.candidates : entryCollections.get(type)) ?? [],
  );
  const conversionForMembers = yield* StepFailureConversion;
  for (const node of graph.nodes) {
    if (node.type === "pack" || node.source === undefined) continue;
    if (
      packs?.blockedMembers.some((member) => member.type === node.type && member.name === node.name)
    )
      continue;
    const binding = accepted.find(
      (candidate) =>
        candidate.type === node.type &&
        candidate.key === Option.getOrUndefined(acceptedRowKey(node)),
    );
    if (binding === undefined || !selectedPackages.has(binding.packageKey)) continue;
    const configured = (yield* settings.entries(node.type))[node.name];
    if (configured !== undefined && configured.kind !== "configuration") continue;
    // An old lock row identifies installed bytes. Only a visible origin can
    // authorize asking the Registry about a derived member in this update.
    if (packs && packs.unavailablePacks.size > 0) {
      const enabled = node.origins.filter((origin) => origin.enabled);
      if (
        enabled.length > 0 &&
        enabled.every(
          (origin) => origin.type === "pack" && packs.unavailablePacks.has(origin.pack.fqn),
        )
      )
        continue;
    }
    const alreadyPlanned = candidates.some((candidate) =>
      "entries" in candidate
        ? candidate.entries.some(
            (member) => member.ref.type === node.type && member.name === node.name,
          )
        : candidate.steps.some((step) =>
            proposedPackageRefs(step).some(
              (ref) => ref.type === node.type && ref.name === binding.entry.identity.name,
            ),
          ),
    );
    if (alreadyPlanned) continue;
    const memberType = node.type;
    const memberSource = node.source;
    const member = yield* withinEffectiveConstraint(graph, node.type, node.name, (effective) =>
      Effect.gen(function* () {
        const resolved = yield* resolveConfiguredEntry({
          type: memberType,
          name: node.name,
          source: memberSource,
          releaseAgeEvaluation: {
            ...releaseAgeEvaluation,
            read: Effect.map(releaseAgeEvaluation.read, (evaluation) =>
              evaluationForDesiredNode(evaluation, node),
            ),
          },
          selectionRange: effective.range,
        });
        const evidence = ("releaseAge" in resolved ? resolved.releaseAge : undefined) ?? {
          holdbacks: [],
          bypasses: [],
        };
        const entry =
          args.reinstall === true
            ? Option.none<UnchangedResolution>()
            : yield* unchangedResolution({ ref: resolved.ref });
        const plan = buildPackMemberStep({
          ref: resolved.ref,
          change: Option.isSome(entry) ? "unchanged" : "updated",
          strictAgentSync: true,
          force: args.reinstall === true || resolved.ref.refType !== "registry",
          desiredEnabled: node.enabled,
          standalone: true,
          toStepFailure: conversionForMembers.toStepFailure,
        }).pipe(Effect.map((step): PlannedUpdate => ({ steps: [step], ...evidence })));
        if (Option.isNone(entry)) return yield* plan;
        const source = artifactSourceOf(resolved.ref);
        return {
          entries: [entry.value],
          keep: () => ({
            steps: [buildUnchangedUpdateStep(entry.value, source)],
            ...evidence,
          }),
          plan,
        } satisfies DeferredUpdatePlan;
      }).pipe(
        Effect.catch((error) =>
          Effect.succeed(
            plannedUpdate(
              workspacePlanningErrorPlan(node.type, node.name, error, conversionForMembers),
            ),
          ),
        ),
      ),
    );
    candidates.push(member);
  }

  // The retained packages a step names a component of. A selection-only step binds
  // nothing and stands alone.
  const namedPackageKeys = (
    step: PlannedJobStep<InstallStepRequirements>,
  ): ReadonlyArray<string> => {
    if (step.selectionOnly !== undefined) return [];
    return (step.subjects ?? []).flatMap(({ type, name }) =>
      components
        .filter((c) => c.type === type && c.name === name)
        .map((binding) => binding.packageKey),
    );
  };
  // A full planner can expose more dependencies. Enroll a deferred
  // candidate once, preserving its original position. Only the resulting
  // steps, never the reason for enrollment, decide which writes are atomic.
  const plannedPackages = new Set<string>();
  const include = (planned: PlannedUpdate) => {
    for (const step of planned.steps) {
      for (const key of retainedPackageKeysForStep(step)) plannedPackages.add(key);
      for (const key of namedPackageKeys(step)) plannedPackages.add(key);
    }
  };
  for (const candidate of candidates) {
    if ("steps" in candidate) include(candidate);
  }
  let size: number;
  do {
    size = plannedPackages.size;
    for (const [index, candidate] of candidates.entries()) {
      if ("steps" in candidate) continue;
      const keys = candidate.groupPackages ?? candidate.entries.map((entry) => entry.packageKey);
      if (!keys.some((key) => plannedPackages.has(key))) continue;
      const planned = yield* candidate.plan;
      candidates[index] = planned;
      include(planned);
    }
  } while (plannedPackages.size > size);

  const collections = candidates.map((candidate) =>
    "entries" in candidate ? candidate.keep() : candidate,
  );
  const finalSteps = collections.flatMap((collection) => collection.steps);
  const holdbacks = normalizeReleaseAgeRecords(
    collections.flatMap((collection) => collection.holdbacks),
  );
  const bypasses = normalizeReleaseAgeRecords(
    collections.flatMap((collection) => collection.bypasses),
  );

  if (finalSteps.length === 0 && holdbacks.length === 0 && bypasses.length === 0) {
    return {
      _tag: "NoConfiguredExtensions",
      message: noConfiguredMessage(args.type),
    } satisfies WorkspaceUpdatePlanResult;
  }

  const releaseAge = {
    evaluatedAt: DateTime.formatIso(releaseAgeEvaluation.evaluatedAt),
    holdbacks,
    bypasses,
  } satisfies NonNullable<Plan<InstallStepRequirements>["releaseAge"]>;

  const acceptedWriter = yield* AcceptedResolutionWriter;
  const conversion = yield* StepFailureConversion;
  const location = yield* WorkspaceLocation;
  const steps = yield* groupRetainedPackageSteps({
    steps: finalSteps,
    artifact: { path: location.baseDir, scope: location.scope, change: "updated" },
    message: "Updated retained package components",
    acceptedResolutions: acceptedWriter.withBatch,
    toStepFailure: conversion.toStepFailure,
    additionalKeys: namedPackageKeys,
  });
  return {
    _tag: "WorkspaceUpdatePlan",
    legacySkillIndexes:
      args.reinstall === true
        ? []
        : legacySkillIndexes(entryCollections.get("skill") ?? [], accepted, priorGraph, graph),
    plan: makeWorkspaceUpdatePlan(
      args.planName,
      args.planDescription,
      steps,
      args.type,
      releaseAge,
    ),
  } satisfies WorkspaceUpdatePlanResult;
});

/**
 * Sweep every selected configured entry and fold the surviving steps into one
 * best-effort plan, or report that the selection had nothing configured to
 * advance. Every entry the sweep resolves from one Git URL and revision is
 * discovered in one shared checkout, and every Git selector the sweep assesses
 * against one URL reads one shared listing of that URL's remote refs.
 */
export const buildWorkspaceUpdatePlan = (
  request: WorkspaceUpdatePlanRequest,
): Effect.Effect<
  WorkspaceUpdatePlanResult,
  ConfiguredUpdateFailure,
  WorkspaceUpdateCollectorContext | ReleaseAgePosture
> => withSharedGitDiscoveryCheckouts(sweepConfiguredEntries(request));
