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
 * An entry that resolves to its accepted resolution, and that an observation
 * made before the sweep found settled in place, is planned as a settled step
 * that acquires, exposes and writes nothing, and validation under the
 * workspace lock observes it again. Every other entry is planned through the
 * same per-type install planner the install routes use, because advancing an
 * accepted resolution is installing the version the source now offers.
 * Components of one retained package are settled together or planned
 * together, so a package that advances is still one closure. A Pack from a
 * Registry whose selected graph is current, every member included and none
 * of them an MCP connection, is planned as one settled unit in the same way;
 * a Pack with any member to plan is planned whole. Selected Packs that share
 * a member, and a Pack and a configured entry that is one of its members,
 * settle together or are planned together.
 *
 * Pack advances resolve first, so every entry is planned against one proposed
 * desired-state graph: a target that a direct declaration and a Pack both
 * require advances within the one effective constraint that graph intersects
 * from every contributor, and a conflict blocks the entry and the Packs that
 * share it.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { OperationRequestBudget } from "@agentxm/host-primitives";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Result from "effect/Result";
import type { Source } from "@agentxm/extension-model/unstable/sources/types";
import type { RegistryClientFactory } from "@agentxm/registry-client";
import type * as Config from "effect/Config";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import type * as Scope from "effect/Scope";

import {
  heldBackReleaseWarnings,
  PackDependencyMissing,
  PackDependencyUnsatisfied,
  makeConfiguredReleaseAgePolicy,
  classifyConfiguredSource,
  type ConfiguredReleaseAgePolicy,
  normalizeReleaseAgeRecords,
  ReleaseAgePosture,
  releaseAgeRecord,
  releaseAgeRecords,
  acceptedConfiguredResolution,
  requireAcceptedRegistryContent,
  acceptedPackDependencyResolver,
  resolveConfiguredHook,
  resolveConfiguredKnowledge,
  resolveConfiguredMcpServer,
  resolveConfiguredPack,
  prepareConfiguredRegistryEntry,
  observeDeclaredRegistrySelections,
  resolveConfiguredRule,
  resolveConfiguredSkill,
  resolveConfiguredSubagent,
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
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { type WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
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
  buildPackMemberStep,
  buildSettledInstallStep,
  settledInstallFor,
  toTypedLabel,
  StepFailureConversion,
  type SettledInstall,
  type SettledInstalls,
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
  planSettledPack,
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
import { assessGitSelector } from "./git-selector.js";
import { AXM_SKILL_FQN } from "@agentxm/cli-maintenance/official-skill/domain";
import {
  activeInstructionsConfig,
  InstructionMaintenanceFailed,
  type InstructionMaintenanceFailure,
  instructionReconciliationReadiness,
  observeInstructions,
} from "@agentxm/workspace-kernel/projection";

export type WorkspaceUpdatableType = InstallableExtensionType;

/**
 * Whether a sweep plans a current Pack as one settled unit. It always does;
 * a test turns this off to plan the same workspace through the Pack planner
 * and compare what the two report.
 */
export const SettlesCurrentPacks = Context.Reference<boolean>(
  "@agentxm/workspace-features/SettlesCurrentPacks",
  { defaultValue: () => true },
);

/**
 * Everything sweeping the configured entries can fail with before a plan
 * exists: the feature's own refusals, whatever resolving one entry against
 * its source surfaced, and the workspace reads the sweep performs.
 */
export type ConfiguredUpdateFailure =
  | OperationRefused
  | Effect.Error<ReturnType<typeof resolveConfiguredSkill>>
  | WorkspaceStateReadFailure
  | WorkspaceSettingsReadFailure;

interface StepFragment {
  readonly key: string;
  readonly step: PlannedJobStep<InstallStepRequirements>;
}

interface CollectedWorkspaceUpdatePlans {
  readonly plans: ReadonlyArray<Plan<InstallStepRequirements>>;
  readonly fragments: ReadonlyArray<StepFragment>;
  readonly holdbacks: ReadonlyArray<ReleaseAgeRecord>;
  readonly bypasses: ReadonlyArray<ReleaseAgeBypassRecord>;
  /** The entries among `fragments` that were planned settled. */
  readonly settled: ReadonlyArray<SettledEntryPlan>;
}

/**
 * An entry planned as a settled step, kept with the plan it has when it does
 * not settle. A retained package settles whole: when another component of the
 * entry's package is planned, the entry is planned too, so the package still
 * forms one closure.
 */
interface SettledEntryPlan {
  readonly entry: SettledInstall;
  /** The settled step exactly as the collected plans carry it. */
  readonly step: PlannedJobStep<InstallStepRequirements>;
  readonly unsettled: Effect.Effect<
    ResolvedPlanCollection,
    Config.ConfigError,
    WorkspaceUpdateCollectorContext
  >;
}

/**
 * The selected Packs of one update group, each planned as a settled unit,
 * kept with the plans the Pack planner makes for them. Selected Packs that
 * share a member settle together or are planned together, and so do a Pack
 * and a configured entry that is one of its members: when any of them is
 * planned, every one of them is planned, as it is when no Pack settles.
 */
interface SettledPackGroup {
  readonly packs: ReadonlyArray<{
    /** The Pack's settled steps exactly as the collected plans carry them. */
    readonly steps: ReadonlyArray<PlannedJobStep<InstallStepRequirements>>;
    /** The Pack's own entry first, then one per member. */
    readonly entries: ReadonlyArray<SettledInstall>;
  }>;
  /** The plan of each Pack of `packs`, in order, through the Pack planner. */
  readonly unsettled: Effect.Effect<
    ReadonlyArray<ResolvedPlanCollection>,
    ConfiguredUpdateFailure,
    WorkspaceUpdateCollectorContext
  >;
}

interface WorkspaceUpdateCollectionRequest extends WorkspaceUpdateNameSelection {
  readonly reinstall: boolean;
  /**
   * What the observation before the sweep found settled in place; empty when
   * the sweep reacquires accepted content.
   */
  readonly settled: SettledInstalls;
  readonly entries: ReadonlyArray<readonly [string, { readonly source?: string | undefined }]>;
  readonly releaseAgeEvaluation: ConfiguredReleaseAgePolicy;
  /**
   * Whether the invoking surface can prompt while a planned advance runs.
   * MCP connections and Pack members are the only advances that would ask.
   */
  readonly nonInteractive: boolean;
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
    CollectedWorkspaceUpdatePlans,
    ConfiguredUpdateFailure,
    WorkspaceUpdateCollectorContext
  >;
}

const hasConfiguredSource = <TEntry extends { readonly source?: string | undefined }>(
  entry: readonly [string, TEntry],
): entry is readonly [string, TEntry & { readonly source: string }] =>
  entry[1].source !== undefined;

export type WorkspaceUpdatePlanResult =
  | {
      readonly _tag: "NoConfiguredExtensions";
      readonly message: string;
    }
  | {
      readonly _tag: "WorkspaceUpdatePlan";
      readonly plan: Plan<InstallStepRequirements>;
      /** The entries the plan reports already current through settled steps. */
      readonly settled: ReadonlyArray<SettledInstall>;
      /**
       * The instruction reconciliation refusal the sweep judged in its read
       * phase, if any; none when it did not judge readiness or could not.
       */
      readonly instructionReadiness: Option.Option<Option.Option<InstructionMaintenanceFailure>>;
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

const workspaceSourceUnchangedPlan = (
  type: InstallableExtensionType,
  name: string,
  source: string,
  scope: WorkspaceScope,
): Plan<InstallStepRequirements> => ({
  _tag: "Plan",
  name: `Skip workspace-sourced ${type}`,
  description: Option.some(`${name} is locally authoritative`),
  jobs: [
    {
      concurrency: 1,
      steps: [
        {
          key: `${type}:${name}`,
          readiness: "ready",
          label: toTypedLabel(type, name),
          run: Effect.succeed({
            result: "success",
            message: `${name} is workspace-sourced and unchanged`,
            artifact: {
              path: source,
              scope,
              change: "unchanged",
              targets: [{ path: source, change: "unchanged" }],
            },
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
): Plan<InstallStepRequirements> => ({
  _tag: "Plan",
  name: `Block configured ${type} update`,
  description: Option.some(`${name} could not be planned`),
  jobs: [
    {
      concurrency: 1,
      steps: [
        {
          key: `${type}:${name}:planning-error`,
          readiness: "ready",
          label: toTypedLabel(type, name),
          run: Effect.fail(conversion.toStepFailure(error)),
        },
      ],
    },
  ],
});

const toCollectedWorkspaceUpdatePlans = ({
  plans,
  holdbacks = [],
  bypasses = [],
  settled = [],
}: {
  readonly plans: ReadonlyArray<Plan<InstallStepRequirements>>;
  readonly holdbacks?: ReadonlyArray<ReleaseAgeRecord>;
  readonly bypasses?: ReadonlyArray<ReleaseAgeBypassRecord>;
  readonly settled?: ReadonlyArray<SettledEntryPlan>;
}): CollectedWorkspaceUpdatePlans => ({
  plans,
  holdbacks,
  bypasses,
  settled,
  fragments: plans.flatMap((plan) =>
    flattenPlanSteps(plan).map((step) => ({ key: step.key ?? step.label, step })),
  ),
});

/** The source provenance an install artifact of `ref` reports, derived from the ref alone. */
const artifactSourceOf = (ref: ExtensionRef) =>
  ref.type === "skill" ? gitHostedSkillArtifactSource(ref) : undefined;

/** The one-step plan an entry found already current becomes. */
const settledInstallPlan = (
  name: string,
  step: PlannedJobStep<InstallStepRequirements>,
): Plan<InstallStepRequirements> => ({
  _tag: "Plan",
  name: `Keep ${name}`,
  description: Option.none(),
  jobs: [{ concurrency: 1, steps: [step] }],
});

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
      readonly collection: ResolvedPlanCollection;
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

const selectorHeldPlan = (label: string, message: string): Plan<InstallStepRequirements> => ({
  _tag: "Plan",
  name: "Hold Git selector",
  description: Option.some(message),
  jobs: [
    {
      concurrency: 1,
      steps: [
        {
          readiness: "ready",
          label,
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

type GitSourceRef = Extract<ExtensionRef, { readonly refType: "git-hosted" }>["source"];

/**
 * Whether the accepted Git resolution came from the declared source: the same
 * repository at the same selector. The accepted resolution records the path
 * discovery found the package under, so a declaration that names no path
 * still matches it; a declaration that names one must name that path.
 */
const acceptedFromDeclaredGitSource = (accepted: GitSourceRef, declared: GitSourceRef): boolean =>
  accepted.url.href === declared.url.href &&
  Option.getOrUndefined(accepted.ref) === Option.getOrUndefined(declared.ref) &&
  (Option.isNone(declared.subPath) ||
    Option.getOrUndefined(accepted.subPath) === declared.subPath.value);

/**
 * Append warnings to every step a plan will run, so the unit that advances
 * says what held it below the newest release.
 */
const withStepWarnings = (
  plan: Plan<InstallStepRequirements>,
  warnings: ReadonlyArray<string>,
): Plan<InstallStepRequirements> => {
  if (warnings.length === 0) return plan;
  const joined = warnings.join("; ");
  return {
    ...plan,
    jobs: plan.jobs.map((job) => ({
      ...job,
      steps: job.steps.map((step): PlannedJobStep<InstallStepRequirements> => {
        if (step.readiness === "error") return step;
        const run = step.run.pipe(
          Effect.map((result): JobStepResult =>
            result.result === "error"
              ? result
              : {
                  ...result,
                  warnings: [...(result.warnings ?? []), ...warnings],
                  message: result.message.length === 0 ? joined : `${result.message}; ${joined}`,
                },
          ),
        );
        return step.readiness === "warn"
          ? { ...step, run }
          : {
              ...step,
              run,
              message: step.message === undefined ? joined : `${step.message}; ${joined}`,
            };
      }),
    })),
  };
};

interface ConfiguredUpdateIntentArgs<TIntent, R> {
  readonly settled?: SettledInstall | undefined;
  readonly reinstall: boolean;
  readonly type: InstallableExtensionType;
  readonly name: string;
  readonly source: string;
  readonly releaseAgeEvaluation: ConfiguredReleaseAgePolicy;
  /**
   * The effective constraint the Registry selects within, with the
   * contributors that intersect to it; the declared range is what is recorded.
   */
  readonly effective?: DesiredEffectiveConstraint;
  readonly fallback: (classifiedSource: Source) => Effect.Effect<
    {
      readonly ref: ExtensionRef;
      readonly versionRange: Option.Option<VersionRange>;
      readonly releaseAge?: {
        readonly holdbacks: ReadonlyArray<ReleaseAgeRecord>;
        readonly bypasses: ReadonlyArray<ReleaseAgeBypassRecord>;
      };
    },
    ConfiguredUpdateFailure,
    R
  >;
  readonly makeIntent: (
    ref: ExtensionRef,
    versionRange: Option.Option<VersionRange>,
  ) => TIntent | undefined;
}

const prepareUpdateIntent = <TIntent, R>(
  args: ConfiguredUpdateIntentArgs<TIntent, R>,
): Effect.Effect<
  Effect.Effect<
    ConfiguredUpdateResolution<TIntent>,
    ConfiguredUpdateFailure,
    R | WorkspaceUpdateCollectorContext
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
    const selectAccepted = (ref: ExtensionRef, versionRange: Option.Option<VersionRange>) => {
      const intent = args.makeIntent(ref, versionRange);
      if (intent === undefined)
        return installRefused({
          category: "internal",
          detail: `Accepted ${args.type} resolution returned ${ref.type}`,
        });
      return Effect.succeed({
        kind: "selected",
        intent,
        subject: { ref, versionRange },
        holdbacks: [],
        bypasses: [],
        warnings: [],
      } as const);
    };
    if (Option.isSome(accepted) && accepted.value.ref.refType !== "registry") {
      return selectAccepted(accepted.value.ref, accepted.value.versionRange);
    }
    const acceptedRegistry = Option.flatMap(accepted, ({ ref }) =>
      ref.refType === "registry" ? Option.some(ref) : Option.none(),
    );
    const selectionRange = Option.isSome(acceptedRegistry)
      ? Option.some(decodeVersionRangeSync(acceptedRegistry.value.version))
      : args.effective?.range;
    const declaredSource = yield* classifyConfiguredSource(args.name, args.source, args.type);
    let fallback: Effect.Effect<
      Effect.Success<ReturnType<typeof args.fallback>>,
      ConfiguredUpdateFailure,
      R | Scope.Scope
    > = Effect.suspend(() => args.fallback(declaredSource));
    if (!args.reinstall && declaredSource.type === "git") {
      const gitSource = declaredSource;
      const selector = Option.getOrUndefined(gitSource.ref);
      const settled = args.settled?.acceptedRef;
      if (selector !== undefined || settled?.refType === "git-hosted") {
        const remote = yield* listRemoteRefs(gitSource.url.href);
        const assessment = assessGitSelector(selector, remote);
        if (
          assessment.kind === "branch" &&
          settled?.refType === "git-hosted" &&
          settled.gitCommitSha === assessment.commit &&
          acceptedFromDeclaredGitSource(settled.source, gitSource)
        ) {
          // This exact commit already supplied the selected package that local preflight verified.
          return selectAccepted(settled, Option.none());
        }
        if (assessment.kind === "branch")
          fallback = yield* atAdvertisedGitRevision(gitSource, assessment.commit, fallback);
        if (assessment.kind === "tag" || assessment.kind === "commit") {
          const accepted = yield* acceptedResolutionRef({ type: args.type, name: args.name });
          if (
            Option.isSome(accepted) &&
            accepted.value.refType === "git-hosted" &&
            accepted.value.type === args.type &&
            acceptedFromDeclaredGitSource(accepted.value.source, gitSource)
          ) {
            const newer = assessment.kind === "tag" ? assessment.newerTag : undefined;
            return Effect.succeed({
              kind: "selector_held",
              message:
                newer === undefined
                  ? `${args.name} is pinned to Git ${assessment.kind} ${selector} and is unchanged`
                  : `${args.name} is pinned to Git tag ${selector}; newer tag ${newer} is available`,
            } as const);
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
        const intent = args.makeIntent(resolution.ref, resolution.versionRange);
        if (intent === undefined) {
          return yield* installRefused({
            category: "internal",
            detail: `Configured ${args.type} resolution returned ${resolution.ref.type}`,
          });
        }
        return {
          kind: "selected",
          intent,
          subject: { ref: resolution.ref, versionRange: resolution.versionRange },
          ...releaseAgeRecords(subject, resolution, resolution.ref.version),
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
      const intent = args.makeIntent(resolved.ref, resolved.versionRange);
      if (intent === undefined) {
        return yield* installRefused({
          category: "internal",
          detail: `Configured ${args.type} resolution returned ${resolved.ref.type}`,
        });
      }
      return {
        kind: "selected",
        intent,
        subject: { ref: resolved.ref, versionRange: resolved.versionRange },
        holdbacks: resolved.releaseAge?.holdbacks ?? [],
        bypasses: resolved.releaseAge?.bypasses ?? [],
        warnings: [],
      } as const;
    });
  });

const resolveUpdateIntent = <TIntent, R>(args: ConfiguredUpdateIntentArgs<TIntent, R>) =>
  prepareUpdateIntent(args).pipe(Effect.flatten);

/**
 * A path, Git or HTTP source names content, not a version. An entry from one
 * that its kind's planner plans reacquires what its source offers now, and
 * the realized artifact says whether anything changed. A Git or HTTP entry
 * whose freshly resolved content is its accepted content and that is settled
 * in place is planned as a settled step instead, which acquires nothing; a
 * path entry always goes through its kind's planner.
 */
const reacquiresContent = (ref: ExtensionRef): boolean => ref.refType !== "registry";

/**
 * What updating one configured entry of a kind needs: how its declared source
 * resolves when the Registry cannot select it, the install intent a resolved
 * ref becomes, and the install planner that intent feeds.
 */
interface EntryUpdateKind<TIntent, RResolve, RPlan> {
  readonly resolve: (
    name: string,
    source: string,
    releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
    selectionRange: Option.Option<VersionRange>,
    classifiedSource?: Source,
    verifiedHttpSkill?: Extract<ExtensionRef, { readonly refType: "http"; readonly type: "skill" }>,
  ) => ReturnType<ConfiguredUpdateIntentArgs<TIntent, RResolve>["fallback"]>;
  readonly makeIntent: (
    ref: ExtensionRef,
    versionRange: Option.Option<VersionRange>,
    reinstall: boolean,
  ) => TIntent | undefined;
  readonly plan: (
    intent: TIntent,
  ) => Effect.Effect<Plan<InstallStepRequirements>, ConfiguredUpdateFailure, RPlan>;
  /** The outcome message the kind's install step reports for an unchanged entry. */
  readonly unchangedMessage?: (name: string) => string;
}

const resolveUpdateIntentFor = <TIntent, RResolve, RPlan>(
  type: InstallableExtensionType,
  kind: EntryUpdateKind<TIntent, RResolve, RPlan>,
  name: string,
  source: string,
  selection: WorkspaceUpdateCollectionRequest,
  effective: DesiredEffectiveConstraint,
) =>
  resolveUpdateIntent({
    type,
    name,
    source,
    releaseAgeEvaluation: selection.releaseAgeEvaluation,
    effective,
    reinstall: selection.reinstall,
    settled: selection.settled.get(`${type}:${name}`),
    fallback: (classifiedSource) => {
      const current = selection.settled.get(`${type}:${name}`)?.acceptedRef;
      return kind.resolve(
        name,
        source,
        selection.releaseAgeEvaluation,
        effective.range,
        classifiedSource,
        !selection.reinstall && current?.refType === "http" && current.type === "skill"
          ? current
          : undefined,
      );
    },
    makeIntent: (ref, versionRange) => kind.makeIntent(ref, versionRange, selection.reinstall),
  });

const resolveMcpServerIntent = (
  graph: DesiredStateGraph,
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  effective: DesiredEffectiveConstraint,
  nonInteractive: boolean,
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
      fallback: (classifiedSource) =>
        resolveConfiguredMcpServer(
          name,
          source,
          releaseAgeEvaluation,
          effective.range,
          classifiedSource,
        ),
      makeIntent: (ref, versionRange) =>
        ref.type === "mcp-server"
          ? ({
              ref,
              localName: decodeExtensionNameSync(name),
              versionRange,
              force: reinstall || reacquiresContent(ref),
              nonInteractive,
            } satisfies Omit<McpServerInstallIntent, "sourceKey">)
          : undefined,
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
  settled: SettledInstall | undefined,
  name: string,
  source: string,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
  nonInteractive: boolean,
  reinstall: boolean,
) =>
  Effect.gen(function* () {
    const evaluation = yield* releaseAgeEvaluation.read;
    return yield* prepareUpdateIntent({
      type: "pack",
      settled,
      reinstall,
      name,
      source,
      releaseAgeEvaluation,
      // A Pack has no parent constraints; select within its declared range.
      fallback: (classifiedSource) =>
        resolveConfiguredPack(name, source, releaseAgeEvaluation, undefined, classifiedSource),
      makeIntent: (ref, versionRange) =>
        ref.type === "pack"
          ? ({
              packToInstall: ref,
              forceCanonical: reinstall,
              ...(reinstall
                ? { dependencyResolver: acceptedPackDependencyResolver(evaluation) }
                : {}),
              versionRange,
              nonInteractive,
              releaseAgeEvaluation: evaluation,
              heldRelease: WORKSPACE_UPDATE_HELD_RELEASE_POLICY,
            } satisfies PackInstallIntent)
          : undefined,
    });
  });

interface ResolvedPlanCollection {
  readonly plans: ReadonlyArray<Plan<InstallStepRequirements>>;
  readonly holdbacks: ReadonlyArray<ReleaseAgeRecord>;
  readonly bypasses: ReadonlyArray<ReleaseAgeBypassRecord>;
  readonly settled?: ReadonlyArray<SettledEntryPlan>;
}

/** What settling a selected entry instead of planning it needs. */
interface EntrySettlement {
  readonly settled: SettledInstalls;
  readonly unchangedMessage?: (name: string) => string;
}

/**
 * One entry's resolution as plans: a held entry as its hold, an entry that
 * resolves to its accepted resolution and was observed settled as a settled
 * step, and every other entry through its kind's planner. A settled entry
 * keeps the warnings, holdbacks and bypasses its resolution reported.
 */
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
  heldLabel: string,
  settlement?: EntrySettlement,
) => {
  // One entry that cannot be planned is a blocked unit, not a failed sweep:
  // the other configured entries still have an advance to report. A
  // configuration that cannot be read is not one entry's condition, so it
  // stops the sweep instead of blocking every unit in turn.
  const blockOnFailure = <R>(
    collection: Effect.Effect<ResolvedPlanCollection, ConfiguredUpdateFailure, R>,
  ) =>
    collection.pipe(
      Effect.catch((error) =>
        error._tag === "ConfigError"
          ? Effect.fail(error)
          : Effect.succeed<ResolvedPlanCollection>({
              plans: [onError(error)],
              holdbacks: [],
              bypasses: [],
            }),
      ),
    );
  const planned = (resolved: Extract<ConfiguredUpdateResolution<TIntent>, { kind: "selected" }>) =>
    buildPlan(resolved.intent).pipe(
      Effect.map((plan): ResolvedPlanCollection => ({
        plans: [withStepWarnings(plan, resolved.warnings)],
        holdbacks: [...resolved.holdbacks, ...(plan.releaseAge?.holdbacks ?? [])],
        bypasses: [...resolved.bypasses, ...(plan.releaseAge?.bypasses ?? [])],
      })),
    );
  const settledOrPlanned = (
    resolved: Extract<ConfiguredUpdateResolution<TIntent>, { kind: "selected" }>,
  ) =>
    Effect.gen(function* () {
      if (settlement === undefined) return yield* planned(resolved);
      const { ref, versionRange } = resolved.subject;
      const name = extensionRefName(ref);
      const entry = yield* settledInstallFor(settlement.settled, {
        ref,
        declaration: { name, versionRange },
      });
      if (Option.isNone(entry)) return yield* planned(resolved);
      const message = settlement.unchangedMessage?.(name);
      const source = artifactSourceOf(ref);
      const plan = withStepWarnings(
        settledInstallPlan(
          name,
          buildSettledInstallStep({
            ref,
            settled: entry.value,
            ...(message === undefined ? {} : { message }),
            ...(source === undefined ? {} : { source }),
          }),
        ),
        resolved.warnings,
      );
      return {
        plans: [plan],
        holdbacks: resolved.holdbacks,
        bypasses: resolved.bypasses,
        settled: flattenPlanSteps(plan).map((step) => ({
          entry: entry.value,
          step,
          unsettled: blockOnFailure(planned(resolved)),
        })),
      } satisfies ResolvedPlanCollection;
    });
  return blockOnFailure(
    resolution.pipe(
      Effect.flatMap((resolved) =>
        resolved.kind === "policy_held"
          ? Effect.succeed<ResolvedPlanCollection>({
              plans: [],
              holdbacks: resolved.holdbacks,
              bypasses: [],
            })
          : resolved.kind === "selector_held"
            ? Effect.succeed<ResolvedPlanCollection>({
                plans: [selectorHeldPlan(heldLabel, resolved.message)],
                holdbacks: [],
                bypasses: [],
              })
            : settledOrPlanned(resolved),
      ),
    ),
  );
};

const collectedWorkspaceSourcePlan = (
  plan: Plan<InstallStepRequirements>,
): ResolvedPlanCollection => ({
  plans: [plan],
  holdbacks: [],
  bypasses: [],
});

/**
 * Plan one configured entry within the effective constraint the graph
 * intersects from every contributor to it, or block the entry on the
 * conflict that constraint reports.
 */
const withinEffectiveConstraint = <E, R>(
  graph: DesiredStateGraph,
  type: WorkspaceEntryUpdatableType,
  name: string,
  plan: (effective: DesiredEffectiveConstraint) => Effect.Effect<ResolvedPlanCollection, E, R>,
): Effect.Effect<ResolvedPlanCollection, E, R> => {
  const effective = effectiveDesiredConstraint(graph, { type, name });
  return Result.isFailure(effective)
    ? Effect.succeed(
        collectedWorkspaceSourcePlan(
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
  <TIntent, RResolve, RPlan extends WorkspaceUpdateCollectorContext>(
    type: Exclude<WorkspaceEntryUpdatableType, "mcp-server">,
    kind: EntryUpdateKind<TIntent, RResolve, RPlan>,
  ) =>
  (selection: WorkspaceUpdateCollectionRequest, graph: DesiredStateGraph) =>
    Effect.gen(function* () {
      const location = yield* WorkspaceLocation;
      const conversion = yield* StepFailureConversion;
      const entries = selection.entries.filter(hasConfiguredSource);
      const resolved = yield* Effect.forEach(
        entries,
        ([name, entry]) =>
          isWorkspaceSourceLocator(entry.source)
            ? Effect.succeed(
                collectedWorkspaceSourcePlan(
                  workspaceSourceUnchangedPlan(type, name, entry.source, location.scope),
                ),
              )
            : withinEffectiveConstraint(graph, type, name, (effective) =>
                collectResolvedPlan(
                  resolveUpdateIntentFor(type, kind, name, entry.source, selection, effective),
                  kind.plan,
                  (error) => workspacePlanningErrorPlan(type, name, error, conversion),
                  toTypedLabel(type, name),
                  {
                    settled: selection.settled,
                    ...(kind.unchangedMessage === undefined
                      ? {}
                      : { unchangedMessage: kind.unchangedMessage }),
                  },
                ),
              ),
        { concurrency: 16 },
      );

      return toCollectedWorkspaceUpdatePlans({
        plans: resolved.flatMap((item) => item.plans),
        holdbacks: resolved.flatMap((item) => item.holdbacks),
        bypasses: resolved.flatMap((item) => item.bypasses),
        settled: resolved.flatMap((item) => item.settled ?? []),
      });
    });

const collectMcpServerPlans = (
  selection: WorkspaceUpdateCollectionRequest,
  graph: DesiredStateGraph,
) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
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

    const resolved = yield* Effect.forEach(
      entries,
      ([name, { source }]) =>
        source === undefined
          ? Effect.succeed(collectedWorkspaceSourcePlan(inlineMcpNotApplicablePlan(name)))
          : isWorkspaceSourceLocator(source)
            ? Effect.succeed(
                collectedWorkspaceSourcePlan(
                  workspaceSourceUnchangedPlan("mcp-server", name, source, location.scope),
                ),
              )
            : withinEffectiveConstraint(graph, "mcp-server", name, (effective) =>
                collectResolvedPlan(
                  resolveMcpServerIntent(
                    graph,
                    name,
                    source,
                    selection.releaseAgeEvaluation,
                    effective,
                    selection.nonInteractive,
                    selection.reinstall,
                  ),
                  (intent) => planMcpServerInstall(intent),
                  (error) => workspacePlanningErrorPlan("mcp-server", name, error, conversion),
                  name,
                ),
              ),
      { concurrency: 16 },
    );

    return toCollectedWorkspaceUpdatePlans({
      plans: resolved.flatMap((item) => item.plans),
      holdbacks: resolved.flatMap((item) => item.holdbacks),
      bypasses: resolved.flatMap((item) => item.bypasses),
    });
  });

/** What refuses a Pack candidate while its update group is prepared. */
type PackCandidateFailure = Parameters<StepFailureConversionService["toStepFailure"]>[0];

/** The plan that reports a Pack candidate its update group's preparation refused. */
const rejectedPackCandidatePlan = (
  advance: SelectedPackAdvance,
  error: PackCandidateFailure,
  conversion: StepFailureConversionService,
): Plan<InstallStepRequirements> => ({
  _tag: "Plan",
  name: `Block Pack candidate ${advance.name}`,
  description: Option.none(),
  jobs: [
    {
      concurrency: 1,
      steps: [
        {
          key: `pack:${advance.name}:planning-error`,
          readiness: "error",
          label: toTypedLabel("pack", advance.name),
          errorMessage: `Rejected candidate ${advance.identity}@${advance.intent.packToInstall.version} during preparation: ${error instanceof PackDependencyMissing ? `Dependency ${error.dependencyTarget} was not found` : error instanceof PackDependencyUnsatisfied ? `Dependency ${error.dependencyTarget} has no visible version satisfying ${error.constraint}` : conversion.toStepFailure(error).detail}. This group's accepted state is unchanged; inspect the named dependency and preview the targeted update after correcting its source or constraint.`,
        },
      ],
    },
  ],
});

/**
 * Collect the update plans of every selected Pack. A Pack whose selected
 * graph is current is planned as one settled unit when every selected Pack
 * of its update group is; a Pack of the group that is not selected, or whose
 * resolution failed, does not stop it, just as the Pack planner plans the
 * selected Packs without it. `instructionsReady` says whether instruction
 * reconciliation may proceed, which a Pack with a Rule or Knowledge member
 * needs before it can settle.
 */
const collectPackPlans = <R>(
  selection: WorkspaceUpdateCollectionRequest,
  instructionsReady: Effect.Effect<boolean, never, R>,
) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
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
                collection: collectedWorkspaceSourcePlan(
                  workspaceSourceUnchangedPlan("pack", name, entry.source, location.scope),
                ),
              } satisfies CollectedPackResolution),
            )
          : preparePackRef(
              selection.settled.get(`pack:${name}`),
              name,
              entry.source,
              selection.releaseAgeEvaluation,
              selection.nonInteractive,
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
                          collection: toCollectedWorkspaceUpdatePlans({
                            plans: [
                              selectorHeldPlan(toTypedLabel("pack", name), resolution.message),
                            ],
                          }),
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
                          collection: toCollectedWorkspaceUpdatePlans({
                            plans: [workspacePlanningErrorPlan("pack", name, error, conversion)],
                          }),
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
      const prevented = selected
        .filter((advance) => group.packIdentities.includes(advance.identity))
        .map((advance) => advance.identity);
      return configuredPackConstraintBlockPlan({
        operation: "update",
        problems: group.problems,
        ...(prevented.length === 0 ? {} : { blockedPackLabels: prevented }),
      });
    });

    const refusedPreparationPacks = new Set(
      blockedGroups
        .filter((group) => group.problems.some((problem) => problem.type !== "constraint-conflict"))
        .flatMap((group) => group.packIdentities),
    );
    let readyAdvances = selected.filter((advance) => !blockedIdentities.has(advance.identity));
    let readyGraph = graph;
    let selectedPlans: ReadonlyArray<Plan<InstallStepRequirements>> = [];
    let settledGroups: ReadonlyArray<SettledPackGroup> = [];
    const settlesPacks = yield* SettlesCurrentPacks;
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
        const settledPlans = new Map(
          (yield* Effect.forEach(
            selections,
            ({ advance, result }) =>
              settlesPacks && Result.isSuccess(result)
                ? planSettledPack({
                    intent: advance.intent,
                    selection: result.success,
                    settled: selection.settled,
                    instructionsReady,
                  }).pipe(
                    Effect.map(
                      Option.match({
                        onNone: () => [],
                        onSome: (settled) => [[advance.identity, settled] as const],
                      }),
                    ),
                  )
                : Effect.succeed([]),
            { concurrency: 16 },
          )).flat(),
        );
        // A current Pack is one settled unit, since the planner would only
        // find every member unchanged; but selected Packs that share a member
        // settle together or are planned together.
        const groupSettles = (identity: string) =>
          groupOf(identity).every(
            (member) =>
              settledPlans.has(member) ||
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
                preparedSelection: result.success,
                projectionRefs,
              }).pipe(Effect.result);
              const settled = settledPlans.get(advance.identity);
              if (settled === undefined || !groupSettles(advance.identity))
                return { advance, planned: yield* planned, settled: undefined };
              return {
                advance,
                planned: Result.succeed(settled.plan),
                settled: { entries: settled.entries, unsettled: planned },
              };
            }),
          { concurrency: 16 },
        );
        for (const plan of plans) {
          if (plan !== undefined && Result.isFailure(plan.planned)) {
            // A missing shared instruction route is a workspace precondition,
            // not a rejected candidate. Preserve its scope-specific recovery.
            if (plan.planned.failure.cause instanceof InstructionMaintenanceFailed)
              return yield* Effect.fail(plan.planned.failure);
            reject(plan.advance.identity, plan.planned.failure);
          }
        }
        selectedPlans = plans.flatMap((plan) =>
          plan !== undefined && Result.isSuccess(plan.planned) ? [plan.planned.success] : [],
        );
        const settledPacks = plans.flatMap((plan) =>
          plan?.settled === undefined || !Result.isSuccess(plan.planned)
            ? []
            : [
                {
                  advance: plan.advance,
                  steps: flattenPlanSteps(plan.planned.success),
                  entries: plan.settled.entries,
                  unsettled: plan.settled.unsettled,
                },
              ],
        );
        settledGroups = groups.flatMap((group): ReadonlyArray<SettledPackGroup> => {
          const members = settledPacks.filter(({ advance }) =>
            group.packIdentities.includes(advance.identity),
          );
          if (members.length === 0) return [];
          // Planned after all, the group is refused whole when one Pack of it
          // is refused, as preparing it refuses it. A sweep plans a settled
          // group after all only when a configured entry that is one of its
          // members is planned on its own, and that entry and the Pack's
          // member are judged by the same observation and the same settings,
          // so a sweep does not reach a refusal here. Were one reached, each
          // Pack of the group would report its rejected candidate while the
          // configured entry kept its own planned step, where preparation
          // would also preserve that entry as blocked by the refused Pack.
          const unsettled = Effect.gen(function* () {
            const planned = yield* Effect.forEach(members, ({ unsettled }) => unsettled, {
              concurrency: 16,
            });
            const refusal = planned.find(Result.isFailure);
            if (refusal !== undefined) {
              if (refusal.failure.cause instanceof InstructionMaintenanceFailed)
                return yield* Effect.fail(refusal.failure);
              return members.map(({ advance }): ResolvedPlanCollection => ({
                plans: [rejectedPackCandidatePlan(advance, refusal.failure, conversion)],
                holdbacks: [],
                bypasses: [],
              }));
            }
            return planned.flatMap((result): ReadonlyArray<ResolvedPlanCollection> =>
              Result.isSuccess(result)
                ? [
                    {
                      plans: [result.success],
                      holdbacks: result.success.releaseAge?.holdbacks ?? [],
                      bypasses: result.success.releaseAge?.bypasses ?? [],
                    },
                  ]
                : [],
            );
          });
          return [{ packs: members, unsettled }];
        });
      }
      if (failed.size === 0) break;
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
      /** The update groups whose Packs were all planned settled. */
      settled: settledGroups,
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
      collection: toCollectedWorkspaceUpdatePlans({
        plans: [
          ...plannedCollections.flatMap((collection) => collection.plans),
          ...blockPlans,
          ...selectedPlans,
        ],
        // A Pack that stays unchanged while a member ages has no step to
        // carry its evidence, so the sweep reports the member records here.
        holdbacks: [
          ...resolvedHoldbacks,
          ...selectedPlans.flatMap((plan) => plan.releaseAge?.holdbacks ?? []),
        ],
        bypasses: [
          ...resolvedBypasses,
          ...selectedPlans.flatMap((plan) => plan.releaseAge?.bypasses ?? []),
        ],
      }),
    };
  });

// Total over every entry type: a missing key is a compile error, so a type can
// never again be silently dropped from workspace update.
const makeWorkspaceUpdateCollectors = (): ReadonlyArray<WorkspaceUpdateCollector> => {
  const collectorsByType = {
    skill: collectEntryPlans("skill", {
      resolve: resolveConfiguredSkill,
      makeIntent: (ref, versionRange, reinstall) =>
        ref.type === "skill"
          ? ({
              skillsToInstall: [{ ref, versionRange }],
              force: reinstall || reacquiresContent(ref),
            } satisfies SkillInstallIntent)
          : undefined,
      plan: planSkillInstall,
    }),
    subagent: collectEntryPlans("subagent", {
      resolve: resolveConfiguredSubagent,
      makeIntent: (ref, versionRange, reinstall) =>
        ref.type === "subagent"
          ? ({
              subagentsToInstall: [{ ref, versionRange }],
              force: reinstall || reacquiresContent(ref),
            } satisfies SubagentInstallIntent)
          : undefined,
      plan: planSubagentInstall,
    }),
    rule: collectEntryPlans("rule", {
      resolve: resolveConfiguredRule,
      makeIntent: (ref, versionRange) =>
        ref.type === "rule"
          ? ({ refs: [{ ref, versionRange }] } satisfies RuleInstallIntent)
          : undefined,
      plan: planRuleInstall,
    }),
    hook: collectEntryPlans("hook", {
      resolve: resolveConfiguredHook,
      makeIntent: (ref, versionRange) =>
        ref.type === "hook"
          ? ({ refs: [{ ref, versionRange }] } satisfies HookInstallIntent)
          : undefined,
      plan: planHookInstall,
      unchangedMessage: (name) => `Installed ${name}`,
    }),
    knowledge: collectEntryPlans("knowledge", {
      resolve: resolveConfiguredKnowledge,
      makeIntent: (ref, versionRange) =>
        ref.type === "knowledge"
          ? ({ refs: [{ ref, versionRange }] } satisfies KnowledgeInstallIntent)
          : undefined,
      plan: planKnowledgeInstall,
      unchangedMessage: (name) => `Installed ${name}`,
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
  presentation: operationPresentation(
    { imperative: "update", past: "Updated", gerund: "Updating" },
    Option.getOrUndefined(type),
  ),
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
  /** Whether the invoking surface can prompt while the planned advance runs. */
  readonly nonInteractive: boolean;
  /**
   * What an observation made before the sweep found settled in place. An
   * entry that resolves to the accepted resolution it was observed against
   * is planned as a settled step instead of through its kind's planner.
   */
  readonly settled: SettledInstalls;
}

/**
 * What refuses instruction reconciliation, judged as the readiness gate
 * before acquisition judges it: nothing when the workspace manages no
 * instruction files.
 */
const instructionReconciliationRefusal = Effect.gen(function* () {
  const config = yield* activeInstructionsConfig();
  if (Option.isNone(config)) return Option.none<InstructionMaintenanceFailure>();
  const snapshot = yield* observeInstructions({ config: config.value });
  const location = yield* WorkspaceLocation;
  return yield* instructionReconciliationReadiness({
    snapshot,
    workspaceRoot: location.baseDir,
  });
});

const sweepConfiguredEntries = Effect.fnUntraced(function* (args: WorkspaceUpdatePlanRequest) {
  const releaseAgeEvaluation = yield* makeConfiguredReleaseAgePolicy();
  // Reacquiring accepted content settles nothing.
  const settled: SettledInstalls = args.reinstall === true ? new Map() : args.settled;
  const accepted = retainedPackageBindings(yield* (yield* LockfileReader).lockfile);
  const priorGraph = yield* (yield* DesiredStateReader).graph();
  const namesForBinding = (binding: (typeof accepted)[number]): ReadonlyArray<string> => {
    const nodes = priorGraph.nodes.filter(
      (node) =>
        node.type === binding.type && Option.getOrUndefined(acceptedRowKey(node)) === binding.key,
    );
    return nodes.length > 0 ? nodes.map((node) => node.name) : [binding.key];
  };
  const requestedNames = args.names === undefined ? undefined : new Set(args.names);
  const selectedPackages = new Set(
    accepted
      .filter(
        (binding) =>
          matchesRequestedType(args.type, binding.type) &&
          namesForBinding(binding).some(
            (name) =>
              (requestedNames === undefined || requestedNames.has(name)) &&
              priorGraph.nodes.some(
                (node) => node.type === binding.type && node.name === name && node.enabled,
              ),
          ),
      )
      .map((binding) => binding.packageKey),
  );
  const settings = yield* SettingsReader;
  const selectionFor = (type: WorkspaceUpdatableType) =>
    Effect.gen(function* () {
      const retainedNames = new Set(
        accepted
          .filter((binding) => binding.type === type && selectedPackages.has(binding.packageKey))
          .flatMap(namesForBinding),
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
        nonInteractive: args.nonInteractive,
        reinstall: args.reinstall === true,
        settled,
      } satisfies WorkspaceUpdateCollectionRequest;
    });
  const selectedType = (type: WorkspaceUpdatableType) =>
    matchesRequestedType(args.type, type) ||
    accepted.some((binding) => binding.type === type && selectedPackages.has(binding.packageKey));
  // Judged at most once, for whichever current Rule or Knowledge bundle,
  // standalone or a Pack member, asks first. Failing to judge readiness is not
  // being ready. The judgement is kept for the readiness gate, which reuses
  // it; it stays none while nothing asked or when it could not be judged.
  const judgedReadiness = yield* Ref.make(
    Option.none<Option.Option<InstructionMaintenanceFailure>>(),
  );
  const instructionsReady = yield* Effect.cached(
    Effect.result(instructionReconciliationRefusal).pipe(
      Effect.map(Result.getSuccess),
      Effect.tap((judged) => Ref.set(judgedReadiness, judged)),
      Effect.map(Option.exists(Option.isNone)),
    ),
  );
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
      ? yield* observeUnit(
          collectorUnit("pack"),
          collectPackPlans(packSelection, instructionsReady),
        )
      : undefined;
  const graph = packs?.graph ?? (yield* readProposedGraph([]));
  const entryCollections = new Map<WorkspaceUpdatableType, CollectedWorkspaceUpdatePlans>();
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
    entryCollections.set(
      type,
      toCollectedWorkspaceUpdatePlans({
        ...collected,
        plans: [
          ...collected.plans,
          ...[...blockedNames].map((name): Plan<InstallStepRequirements> => ({
            _tag: "Plan",
            name: `Block member ${name}`,
            description: Option.none(),
            jobs: [
              {
                concurrency: 1,
                steps: [
                  {
                    key: `${type}:${name}:pack-preparation`,
                    readiness: "error",
                    label: toTypedLabel(type, name),
                    errorMessage: `Preserved ${type}:${name} because a Pack sharing it failed preparation; inspect the Pack candidate refusal.`,
                  },
                ],
              },
            ],
          })),
        ],
      }),
    );
  }
  const collections = installableExtensionTypes.flatMap((type) => {
    const collection = type === "pack" ? packs?.collection : entryCollections.get(type);
    return collection === undefined ? [] : [collection];
  });
  const fragments = collections.flatMap((collection) => collection.fragments);
  const settledEntries = collections.flatMap((collection) => collection.settled);
  const derivedResolvers = {
    skill: resolveConfiguredSkill,
    subagent: resolveConfiguredSubagent,
    rule: resolveConfiguredRule,
    hook: resolveConfiguredHook,
    knowledge: resolveConfiguredKnowledge,
    "mcp-server": resolveConfiguredMcpServer,
  };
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
    // A Pack planned settled names its members only in its marker.
    const alreadyPlanned = fragments.some(
      ({ step }) =>
        step.readiness !== "error" &&
        ([
          ...(step.acquisitionRefs ?? []),
          ...(step.sourceBinding === undefined
            ? []
            : [step.sourceBinding.ref, ...(step.sourceBinding.members ?? [])]),
        ].some((ref) => ref.type === node.type && ref.name === binding.entry.identity.name) ||
          step.settled?.members.some(
            (member) => member.type === node.type && member.name === node.name,
          ) === true),
    );
    if (alreadyPlanned) continue;
    const memberType = node.type;
    const memberSource = node.source;
    const member = yield* withinEffectiveConstraint(graph, node.type, node.name, (effective) =>
      Effect.gen(function* () {
        const resolved = yield* derivedResolvers[memberType](
          node.name,
          memberSource,
          releaseAgeEvaluation,
          effective.range,
        );
        const unsettled = buildPackMemberStep({
          ref: resolved.ref,
          nonInteractive: args.nonInteractive,
          strictAgentSync: true,
          force: args.reinstall === true || resolved.ref.refType !== "registry",
          desiredEnabled: node.enabled,
          standalone: true,
          toStepFailure: conversionForMembers.toStepFailure,
        }).pipe(
          Effect.map((step): ResolvedPlanCollection => ({
            plans: [
              {
                _tag: "Plan",
                name: `Update ${node.name}`,
                description: Option.none(),
                jobs: [{ concurrency: 1, steps: [step] }],
              },
            ],
            holdbacks: [],
            bypasses: [],
          })),
        );
        // A derived member declares nothing of its own, so its install step
        // would find it satisfied without re-declaring any intent.
        const entry = yield* settledInstallFor(settled, { ref: resolved.ref });
        if (Option.isNone(entry)) return toCollectedWorkspaceUpdatePlans(yield* unsettled);
        const source = artifactSourceOf(resolved.ref);
        const step = buildSettledInstallStep({
          ref: resolved.ref,
          settled: entry.value,
          ...(source === undefined ? {} : { source }),
        });
        return toCollectedWorkspaceUpdatePlans({
          plans: [settledInstallPlan(node.name, step)],
          settled: [{ entry: entry.value, step, unsettled }],
        });
      }).pipe(
        Effect.catch((error) =>
          Effect.succeed(
            toCollectedWorkspaceUpdatePlans({
              plans: [
                workspacePlanningErrorPlan(node.type, node.name, error, conversionForMembers),
              ],
            }),
          ),
        ),
      ),
    );
    const collected = toCollectedWorkspaceUpdatePlans(member);
    fragments.push(...collected.fragments);
    settledEntries.push(...collected.settled);
  }

  // The retained packages a step names a component of. A settled step binds
  // nothing and stands alone.
  const namedPackageKeys = (
    step: PlannedJobStep<InstallStepRequirements>,
  ): ReadonlyArray<string> => {
    if (step.settled !== undefined) return [];
    const fragment = fragments.find((fragment) => fragment.step === step);
    if (fragment === undefined) return [];
    return accepted.flatMap((binding) =>
      namesForBinding(binding).some(
        (name) =>
          fragment.key === `${binding.type}:${name}` ||
          fragment.key.startsWith(`${binding.type}:${name}:`) ||
          step.label === toTypedLabel(binding.type, name),
      )
        ? [binding.packageKey]
        : [],
    );
  };
  // Every retained package a step settles with, as grouping keys it.
  const packageKeysOf = (step: PlannedJobStep<InstallStepRequirements>): ReadonlyArray<string> => [
    ...(step.readiness === "error"
      ? []
      : [
          ...(step.acquisitionRefs ?? []),
          ...(step.sourceBinding === undefined
            ? []
            : [step.sourceBinding.ref, ...(step.sourceBinding.members ?? [])]),
        ]
    ).flatMap((ref) => (ref.refType === "workspace" ? [] : [retainedPackageKeyForRef(ref)])),
    ...namedPackageKeys(step),
  ];
  const replanned: Array<ResolvedPlanCollection> = [];
  let keptSettled: ReadonlyArray<SettledEntryPlan> = settledEntries;
  // Plan settled entries through their kinds' planners after all, in place
  // of their settled steps.
  const unsettle = Effect.fnUntraced(function* (entries: ReadonlyArray<SettledEntryPlan>) {
    keptSettled = keptSettled.filter((settledEntry) => !entries.includes(settledEntry));
    for (const settledEntry of entries) {
      const unsettled = yield* settledEntry.unsettled;
      const planned = toCollectedWorkspaceUpdatePlans(unsettled).fragments;
      const index = fragments.findIndex(({ step }) => step === settledEntry.step);
      if (index < 0) fragments.push(...planned);
      else fragments.splice(index, 1, ...planned);
      replanned.push(unsettled);
    }
  });
  // A Rule or Knowledge planner refuses an entry, current or not, when
  // instruction reconciliation cannot proceed, for example while a managed
  // region of `.gitignore` is malformed. The settled observation does not
  // judge that, so those entries are planned and report the refusal. Failing
  // to judge readiness is not being ready.
  const instructionContributors = keptSettled.filter(
    ({ entry }) => entry.type === "rule" || entry.type === "knowledge",
  );
  if (instructionContributors.length > 0 && !(yield* instructionsReady))
    yield* unsettle(instructionContributors);
  let keptPackGroups: ReadonlyArray<SettledPackGroup> = packs?.settled ?? [];
  // Plan the Packs of settled update groups through the Pack planner after
  // all, each in place of its settled step.
  const unsettlePacks = Effect.fnUntraced(function* (groups: ReadonlyArray<SettledPackGroup>) {
    keptPackGroups = keptPackGroups.filter((group) => !groups.includes(group));
    for (const group of groups) {
      const unsettled = yield* group.unsettled;
      group.packs.forEach((pack, index) => {
        const collection = unsettled[index];
        const planned =
          collection === undefined ? [] : toCollectedWorkspaceUpdatePlans(collection).fragments;
        const at = fragments.findIndex(({ step }) => pack.steps.includes(step));
        const others = fragments.filter(({ step }) => !pack.steps.includes(step));
        fragments.splice(
          0,
          fragments.length,
          ...(at < 0
            ? [...others, ...planned]
            : [...others.slice(0, at), ...planned, ...others.slice(at)]),
        );
        if (collection !== undefined) replanned.push(collection);
      });
    }
  });
  // A retained package settles whole: when any of its components is planned,
  // every component that settled is planned too, so the package advances as
  // the one closure it would form had none of them settled. A Pack settles
  // with its members the same way, and with the other Packs of its update
  // group: when a member's package is planned on its own, the group is
  // planned, and a planned Pack plans the member entries it acquires.
  while (true) {
    const plannedPackages = new Set(fragments.flatMap(({ step }) => packageKeysOf(step)));
    const joining = keptSettled.filter(({ entry }) => plannedPackages.has(entry.packageKey));
    const joiningPacks = keptPackGroups.filter((group) =>
      group.packs.some(({ entries }) =>
        entries.some((entry) => plannedPackages.has(entry.packageKey)),
      ),
    );
    if (joining.length === 0 && joiningPacks.length === 0) break;
    yield* unsettle(joining);
    yield* unsettlePacks(joiningPacks);
  }

  const holdbacks = normalizeReleaseAgeRecords([
    ...collections.flatMap((collection) => collection.holdbacks),
    ...replanned.flatMap((collection) => collection.holdbacks),
  ]);
  const bypasses = normalizeReleaseAgeRecords([
    ...collections.flatMap((collection) => collection.bypasses),
    ...replanned.flatMap((collection) => collection.bypasses),
  ]);

  if (fragments.length === 0 && holdbacks.length === 0) {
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
    steps: fragments.map(({ step }) => step),
    artifact: { path: location.baseDir, scope: location.scope, change: "updated" },
    message: "Updated retained package components",
    acceptedResolutions: acceptedWriter.withBatch,
    toStepFailure: conversion.toStepFailure,
    additionalKeys: namedPackageKeys,
  });
  return {
    _tag: "WorkspaceUpdatePlan",
    plan: makeWorkspaceUpdatePlan(
      args.planName,
      args.planDescription,
      steps,
      args.type,
      releaseAge,
    ),
    settled: [
      ...keptSettled.map(({ entry }) => entry),
      ...keptPackGroups.flatMap((group) => group.packs.flatMap(({ entries }) => entries)),
    ],
    instructionReadiness: yield* Ref.get(judgedReadiness),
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
