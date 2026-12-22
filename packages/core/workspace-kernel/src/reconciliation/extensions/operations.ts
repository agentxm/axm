import type { NativeEntryRemoval } from "../../locations/index.js";
import type { HookConfigurationValues } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import type * as FileSystem from "effect/FileSystem";
import type { NativeWriteAuthority } from "../../agent-adapters/index.js";
import * as Path from "effect/Path";
import {
  LifecyclePostconditionViolated,
  ScaffoldedExtensionUnresolved,
  type ArtifactChange,
  installRefused,
  StepFailure,
  type JobStepArtifact,
  type JobStepResult,
  type PlannedJobStep,
  plannedPackageSource,
} from "../../operations/index.js";
import { fromFileLocation } from "@agentxm/host-primitives";
/**
 * Shared extension closure recipes — install, materialize, uninstall, and the
 * authored-package transition.
 *
 * A recipe composes one manager's contract into one plan step. Requirements
 * stay explicit: the step declares the manager's `R` plus the transaction
 * scope its closure runs in, and the command boundary composes them once. The
 * facts a materialization observed travel from `materializeInstall` to the
 * settings and lockfile writes and to the step's artifact as values.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect";
import {
  runWorkspaceTransaction,
  type WorkspaceOperations,
  SettingsReader,
  settingsEntries,
  SettingsWriter,
  AcceptedResolutionWriter,
  DesiredStateReader,
  type DesiredStateGraph,
  WorkspaceLocation,
  type WorkspaceStateReadFailure,
  type WorkspaceStateMutationFailure,
  type WorkspaceSettingsReadFailure,
  type WorkspaceLockfileReadFailure,
  type WorkspaceLockfileMutationFailure,
  type ExtensionTarget,
  type ExtensionTargetFor,
  desiredIdentityOfRef,
  desiredExtensionKey,
  desiredReachability,
  acceptedCanonicalOwnership,
  prepareWorkspaceRead,
  workspaceQuery,
  withPublishedPackageReads,
} from "../../workspace-state/index.js";
import { declareMaterialization, recordMaterialization } from "./declaration.js";
import { CurrentProjectionOwners, type AggregateUnitOwner } from "../aggregate-projection-step.js";
import { observeSatisfiedInstall } from "./satisfied-install.js";
import type { UnchangedResolution } from "./unchanged-resolution.js";
import { registrySourcePath } from "./registry-source-artifact.js";
import { LockfileReader, lockEntryVersion } from "../../workspace-state/index.js";
import * as Option from "effect/Option";

import { SourceAuthorityBlocked } from "../../resolution/index.js";
import {
  applyObservedInstructionSurfacePlans,
  type InstructionMaintenanceFailure,
  captureAgentOutputAuthority,
} from "../../projection/index.js";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { PackageUrlParts } from "@agentxm/extension-model/unstable/packaging/package-url";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import { evaluateSourceAuthority } from "../../resolution/index.js";
import { extensionRefLifecycleWarnings } from "../../resolution/index.js";
import {
  FootprintRecorder,
  isWorkspaceFootprint,
  readFootprint,
  type FootprintObservation,
} from "../../settlement/index.js";

import type {
  WorkspaceTransactionFailure,
  WorkspaceRestorationIncomplete,
  WorkspaceTransactionScope,
} from "../../settlement/index.js";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import type {
  AuthorMaterialization,
  InstallMaterialization,
  MaterializationConfiguration,
  MaterializationProjection,
  SynchronizeMaterialization,
  UninstallMaterialization,
  NativeProjectionOptions,
} from "../../materialization/index.js";

// -----------------------------------------------------------------------------
// Target Helpers
// -----------------------------------------------------------------------------

/**
 * Derive an ExtensionTarget from an ExtensionRef.
 *
 * Pack targets include owner; leaf-extension targets are name-only.
 */
export function targetFromRef<TRef extends ExtensionRef>(ref: TRef): ExtensionTargetFor<TRef>;
export function targetFromRef(ref: ExtensionRef): ExtensionTarget {
  const name = extensionRefName(ref);
  return ref.type === "pack" ? { type: "pack", name, owner: ref.owner } : { type: ref.type, name };
}

/**
 * Select the Registry lifecycle notices carried by a reference or return undefined when none
 * apply.
 */
export const extensionRefRegistryLifecycle = (ref: ExtensionRef) => {
  if (ref.refType !== "registry") return undefined;
  if (ref.archival === undefined && ref.deprecation === undefined) return undefined;
  return {
    ...(ref.archival === undefined ? {} : { archival: ref.archival }),
    ...(ref.deprecation === undefined ? {} : { deprecation: ref.deprecation }),
  };
};

/** Only a new contributor can authorize insertion. An unknown prior
 * route cannot. Each owner's names belong to that owner's output. */
export const installProjectionOptions = (
  prior: DesiredStateGraph,
  priorAuthority: NativeProjectionOptions["priorAuthority"],
  additions: ReadonlyArray<ExtensionRef>,
): NativeProjectionOptions => ({
  ...(priorAuthority === undefined ? {} : { priorAuthority }),
  nativeInsertionEligibleNames: new Set(
    additions.flatMap((ref) => {
      const target = targetFromRef(ref);
      return (target.type === "rule" || target.type === "knowledge" || target.type === "hook") &&
        desiredReachability(prior, target).decision === "not-reached"
        ? [target.name]
        : [];
    }),
  ),
});

/**
 * Produce a display label from an ExtensionTarget.
 *
 * One policy, for every planner: the qualified identity `owner/type/name`
 * where the owner is known, and `type/name` where it is not. A ledger that
 * mixes `code-review` with `@acme/packs/review-kit` asks a reader to work out
 * what each row is, and shortening a name in the middle takes the type
 * segment first — the one part that tells `@acme/skills/docs` from
 * `@acme/knowledge/docs` — so every row states its type.
 */
export const toTypedLabel = (type: ExtensionTarget["type"], name: string): string =>
  `${toExtensionTypePlural(type)}/${name}`;

/** Format a typed target label, qualifying Pack names with their owner. */
export const toLabel = (target: ExtensionTarget): string =>
  target.type === "pack"
    ? `${target.owner}/${toTypedLabel(target.type, target.name)}`
    : toTypedLabel(target.type, target.name);

/**
 * Produce a stable step identity key from an ExtensionTarget.
 *
 * This is internal plan identity, not display text.
 */
export const toStepKey = (target: ExtensionTarget): string =>
  target.type === "pack"
    ? `${target.type}:${target.owner}/${target.name}`
    : `${target.type}:${target.name}`;

/**
 * Format a single PackageUrlParts as a compact display string.
 *
 * Examples: `pkg:npm/react`, `pkg:npm/@angular/core@18.0.0`
 */
const formatPackageUrlParts = (parts: PackageUrlParts): string => {
  const ns = parts.namespace !== undefined ? `${parts.namespace}/` : "";
  const ver = parts.version !== undefined ? `@${parts.version}` : "";
  return `pkg:${parts.type}/${ns}${parts.name}${ver}`;
};

/**
 * Build a display label with optional packages suffix.
 *
 * When packages is non-empty, appends them parenthesized:
 *   `code-review (pkg:npm/react, pkg:npm/typescript)`
 */
export const toLabelWithCompanions = (
  target: ExtensionTarget,
  packages: ReadonlyArray<PackageUrlParts>,
): string => {
  const base = toLabel(target);
  if (packages.length === 0) return base;
  const purls = packages.map(formatPackageUrlParts).join(", ");
  return `${base} (${purls})`;
};

// -----------------------------------------------------------------------------
// Shared step vocabulary
// -----------------------------------------------------------------------------

/**
 * Cross-cutting uninstall dependency-retention policy: whether an installed
 * Pack still requires the target's package.
 */
export interface UninstallRetentionPolicy<F = never, R = never> {
  readonly isRequiredByInstalledPack: (args: {
    readonly target: ExtensionTarget;
  }) => Effect.Effect<boolean, CallerStepFailure<F>, R>;
}

/**
 * Shared transition failures plus the caller's operation-specific failures.
 * The shared algorithm does not depend on extension-kind adapter errors.
 */
export type CallerStepFailure<F = never> =
  | WorkspaceStateReadFailure
  | WorkspaceStateMutationFailure
  | WorkspaceSettingsReadFailure
  | InstructionMaintenanceFailure
  | WorkspaceTransactionFailure
  | WorkspaceRestorationIncomplete
  | SourceAuthorityBlocked
  | LifecyclePostconditionViolated
  | F;

/**
 * The one conversion from a recipe's typed failure union into the serialized
 * plan-step vocabulary. Categories and wording are the boundary's, so machine
 * output does not depend on which side of the seam rendered the failure; the
 * recipe applies it once, at the edge of the step.
 */
interface StepFailureAdapter<F = never> {
  readonly toStepFailure: (failure: CallerStepFailure<F>) => StepFailure;
}

/**
 * What every recipe adds on top of its manager's own requirements: the
 * transaction scope its closure opens, workspace state services, and the
 * platform dependencies still required by those state writers.
 */
export type RecipeRequirements =
  | LockfileReader
  | NativeWriteAuthority
  | NativeEntryRemoval
  | WorkspaceOperations
  | WorkspaceTransactionScope
  | FootprintRecorder
  | WorkspaceLocation
  | FileSystem.FileSystem
  | Path.Path
  | SettingsReader
  | SettingsWriter
  | AcceptedResolutionWriter
  | DesiredStateReader;

const NO_PROJECTION_WARNINGS: ReadonlyArray<string> = [];

/**
 * Render the manager's shared aggregate units and return the operator-facing
 * report for every desired contributor those units could not render. The
 * report travels with the step that performed the render.
 */
const applyManagerProjectionPlans = <F, R>(
  manager: MaterializationProjection<F, R>,
  options?: NativeProjectionOptions,
): Effect.Effect<
  ReadonlyArray<string>,
  | F
  | WorkspaceSettingsReadFailure
  | WorkspaceLockfileReadFailure
  | WorkspaceLockfileMutationFailure
  | InstructionMaintenanceFailure,
  | R
  | NativeWriteAuthority
  | NativeEntryRemoval
  | FileSystem.FileSystem
  | Path.Path
  | SettingsReader
  | WorkspaceLocation
  | WorkspaceOperations
  | LockfileReader
  | AcceptedResolutionWriter
> =>
  manager.observedProjectionPlans === undefined
    ? Effect.succeed(NO_PROJECTION_WARNINGS)
    : manager.observedProjectionPlans(options, applyObservedInstructionSurfacePlans);

// -----------------------------------------------------------------------------
// Install change classification
// -----------------------------------------------------------------------------

/** What a kind presents about an install; the recipe decides its `change`. */
export type InstallArtifactPresentation = Omit<JobStepArtifact, "change">;

/** The changes an install can report; removal belongs to uninstall. */
export type InstallChange = Exclude<ArtifactChange, "removed">;

/**
 * Whether an install changed anything, decided once from what the transition
 * durably wrote: no observed footprint is `unchanged`; a footprint on a target
 * the workspace already held is `updated`; otherwise `created`. Every kind and
 * route — direct, Pack member, MCP, recovery — reports through this rule, so a
 * repeated install is a no-op wherever its writers found nothing to change.
 */
export const classifyInstallChange = (args: {
  readonly installedBefore: boolean;
  readonly footprint: ReadonlyArray<FootprintObservation>;
}): InstallChange =>
  args.footprint.length === 0 ? "unchanged" : args.installedBefore ? "updated" : "created";

/**
 * The change a planner forecasts before anything runs; execution replaces the
 * forecast with the observed classification.
 */
export const forecastInstallChange = (args: {
  readonly installedBefore: boolean;
}): InstallChange => (args.installedBefore ? "updated" : "created");

/** Run one transition and return the durable workspace changes recorded during it. */
const observeFootprint = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>,
): Effect.fn.Return<
  { readonly value: A; readonly footprint: ReadonlyArray<FootprintObservation> },
  E,
  R | FootprintRecorder | WorkspaceLocation | Path.Path
> {
  const location = yield* WorkspaceLocation;
  const path = yield* Path.Path;
  const before = (yield* readFootprint).length;
  const value = yield* effect;
  const footprint = (yield* readFootprint)
    .slice(before)
    .filter(isWorkspaceFootprint(path, location.baseDir));
  return { value, footprint };
});

// -----------------------------------------------------------------------------
// Install Operation
// -----------------------------------------------------------------------------

/** Mutable source inputs are part of the candidate, even before first acceptance. */
const sourceMaterialPaths = (ref: ExtensionRef): ReadonlyArray<string> => {
  if (ref.refType !== "local" && ref.refType !== "workspace") return [];
  const location = fromFileLocation(ref.location).replaceAll("\\", "/");
  const component = ref.refType === "local" ? ref.distribution?.componentPath : undefined;
  const suffix = component === undefined || component === "." ? "" : `/${component}`;
  return [
    suffix !== "" && location.endsWith(suffix) ? location.slice(0, -suffix.length) : location,
  ];
};

export interface InstallOperationArgs<
  TRef extends ExtensionRef,
  TMaterialization,
  F = never,
  R = never,
> extends StepFailureAdapter<F> {
  readonly ref: TRef;
  /** A containing graph closure can carry its captured prior reachability. */
  readonly nativeInsertionEligible?: boolean;
  /** Explicit Hook consumer values committed with acquisition and native projection. */
  readonly hookConfiguration?: HookConfigurationValues;
  /** The explicit desired root to declare; absent for derived materialization. */
  readonly declaration?: { readonly name: string; readonly versionRange: Option.Option<string> };
  /** When true, re-materialize unconditionally (repair path for forced reinstalls). */
  readonly force?: boolean;
  /** A directly selected owner participates in any shared transaction it joins. */
  readonly projectionOwners?: ReadonlyArray<AggregateUnitOwner>;
  /** A Pack validates its graph. A direct selection still checks member presence. */
  readonly enclosingClosure?: "pack" | "selection";
  /**
   * Optional presenter metadata computed after the transition settled. The
   * recipe has already classified `change` from the observed footprint; the
   * presenter names paths, agents, and versions around it.
   */
  readonly buildArtifact?: (args: {
    readonly change: InstallChange;
    readonly materialization: Option.Option<TMaterialization>;
  }) => Effect.Effect<InstallArtifactPresentation, CallerStepFailure<F>, R>;
  /** Read-only preview facts captured before acquisition. */
  readonly plannedArtifact?: JobStepArtifact;
  /** Other exact sources included in native units rewritten by this install. */
  readonly projectionExposureRefs?: ReadonlyArray<ExtensionRef>;
  /** Optional outcome message for type-specific install presenters. */
  readonly message?: string;
  /** Explicit destructive source-authority transition used only by demotion. */
  readonly sourceReplacements?: ReadonlyArray<Pick<ExtensionTarget, "type" | "name">>;
}

export interface AuthoredExtensionOperationArgs<
  TRef extends ExtensionRef,
  TMaterialization,
  F = never,
  R = never,
> extends Pick<
  InstallOperationArgs<TRef, TMaterialization, F | ScaffoldedExtensionUnresolved, R>,
  "toStepFailure" | "plannedArtifact" | "buildArtifact"
> {
  readonly target: ExtensionTargetFor<TRef>;
  /** Collision checks repeated under the workspace transition lock before the first write. */
  readonly preflight?: Effect.Effect<void, CallerStepFailure<F>, R>;
  readonly nativeInsertionEligible?: boolean;
  readonly scaffold: Effect.Effect<unknown, CallerStepFailure<F>, R>;
  readonly markAuthored: Effect.Effect<void, CallerStepFailure<F>, R>;
  /** Resolve the selected canonical package from the published bytes, even when it is inactive. */
  readonly readDeclaredPackage: Effect.Effect<TRef, CallerStepFailure<F>, R>;
  readonly message: string;
  readonly label?: string;
  /** Canonical workspace package path protected by the transaction snapshot. */
  readonly location: string;
  /** Additional files that the authored transition may update transactionally. */
  readonly transactionTargets?: ReadonlyArray<string>;
  /** Whether the new authored extension should remain materialized after creation. */
  readonly enabled?: boolean;
  /** Type-specific projection path for authored extensions with specialized installers. */
  readonly materializeInstall?: (
    ref: TRef,
    options: { readonly nativeInsertionEligible: boolean },
  ) => Effect.Effect<Option.Option<TMaterialization>, CallerStepFailure<F>, R>;
  /** An inactive conversion can withdraw its explicitly selected native source. */
  readonly settleInactive?: Effect.Effect<Option.Option<TMaterialization>, CallerStepFailure<F>, R>;
  /**
   * Skip the global materializability preflight when replacing an explicitly
   * selected native/configured source with a new workspace-authored extension.
   */
  readonly allowConfiguredSourceTransition?: boolean;
}

const isConfigured = <F, R>(
  manager: MaterializationConfiguration<F, R>,
  target: ExtensionTarget,
): Effect.Effect<boolean, F, R> => {
  if (manager.isConfigured !== undefined) return manager.isConfigured({ target });
  if (manager.getConfiguredSource === undefined) return Effect.succeed(false);
  return manager.getConfiguredSource({ target }).pipe(Effect.map(Option.isSome));
};

/**
 * Execute the canonical install sequence.
 *
 * Root installs materialize and commit desired state plus any accepted external
 * resolution before validating the observable postcondition. Pack-derived
 * installs omit the root settings declaration while retaining that resolution.
 */
const runInstallOperation = Effect.fnUntraced(
  function* <TRef extends ExtensionRef, TMaterialization, F, R>(
    manager: InstallMaterialization<TRef, TMaterialization, CallerStepFailure<F>, R>,
    args: InstallOperationArgs<TRef, TMaterialization, F, R>,
    intent: "install" | "verify",
  ): Effect.fn.Return<JobStepResult, CallerStepFailure<F> | StepFailure, R | RecipeRequirements> {
    const target = targetFromRef(args.ref);
    const publishHere =
      manager.observedProjectionPlans !== undefined &&
      args.enclosingClosure === undefined &&
      !(yield* CurrentProjectionOwners).some(({ type }) => type === target.type);
    // The write-free preflight shares one document view; it ends before the
    // transaction, whose readers and writers observe the workspace afresh.
    const {
      priorGraph,
      satisfied,
      priorAuthority,
      installedBefore,
      unchangedPresentation,
      previousVersion,
    } = yield* prepareWorkspaceRead(
      Effect.gen(function* () {
        // The desired-state graph is the one authority for what the workspace
        // already holds for this target.
        const priorGraph = yield* DesiredStateReader.graph;
        const configured = priorGraph.nodes.find(
          (node) => node.type === target.type && node.name === target.name,
        );
        const authority = evaluateSourceAuthority({
          target: {
            ...target,
            identity:
              configured === undefined
                ? toStepKey(target)
                : desiredExtensionKey(configured.identity),
          },
          relationship: { kind: "root" },
          requested: desiredIdentityOfRef(args.ref),
          ...(configured === undefined ? {} : { configured: { identity: configured.identity } }),
          allowWorkspaceReplacement:
            args.sourceReplacements?.some(
              (replacement) => replacement.type === target.type && replacement.name === target.name,
            ) === true,
        });
        if (authority.kind === "blocked") {
          return yield* new SourceAuthorityBlocked({
            detail: authority.fact.detail,
            recovery: authority.fact.recovery,
          });
        }
        const satisfied =
          args.sourceReplacements?.length || args.hookConfiguration !== undefined
            ? Option.none()
            : yield* observeSatisfiedInstall(args);
        const priorAuthority =
          Option.isNone(satisfied) && publishHere
            ? yield* captureAgentOutputAuthority()
            : undefined;
        const installedBefore =
          Option.isSome(satisfied) || (yield* manager.isInstalled({ target }));
        const unchangedPresentation =
          Option.isSome(satisfied) && args.buildArtifact !== undefined
            ? yield* args.buildArtifact({ change: "unchanged", materialization: Option.none() })
            : undefined;
        // The version this install replaces, read before its transaction
        // accepts the new one, so every kind's row can say what it moved from.
        const previousVersion = Option.getOrUndefined(
          Option.flatMapNullishOr(
            yield* (yield* LockfileReader).entry(target.type, target.name).pipe(
              Effect.mapError(
                (cause) =>
                  new StepFailure({
                    category: "conflict",
                    detail: `Accepted resolution could not be read for ${target.name}`,
                    cause,
                  }),
              ),
            ),
            lockEntryVersion,
          ),
        );
        return {
          priorGraph,
          satisfied,
          priorAuthority,
          installedBefore,
          unchangedPresentation,
          previousVersion,
        };
      }),
      "observations",
    );
    if (Option.isSome(satisfied)) {
      const presentation = unchangedPresentation;
      const registryLifecycle = extensionRefRegistryLifecycle(args.ref);
      return {
        result: "success" as const,
        message: args.message ?? "Applied install operation",
        ...(presentation === undefined
          ? { disposition: "unchanged" as const }
          : {
              artifact: {
                ...presentation,
                change: "unchanged" as const,
                ...(args.ref.type === "pack"
                  ? {}
                  : {
                      nativeLocations: satisfied.value.nativeLocations,
                      ...(presentation.agents === undefined
                        ? {}
                        : {
                            agents: satisfied.value.agentOutputStatuses.map(
                              ({ agentId }) => agentId,
                            ),
                          }),
                    }),
                ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
              },
            }),
      } satisfies JobStepResult;
    }
    if (intent === "verify")
      return yield* new StepFailure({
        category: "conflict",
        detail: `The previously satisfied ${toLabel(target)} changed. Retry the install to review it.`,
      });
    return yield* withPublishedPackageReads(undefined, (observePublished) =>
      Effect.gen(function* () {
        const { value: transaction, footprint } = yield* observeFootprint(
          runWorkspaceTransaction({
            claimDefaultTargets: args.enclosingClosure !== "pack",
            // One lockfile commit carries the resolution with the projection rows
            // it renders, so exact withdrawal can restore the prior bytes. An
            // enclosing closure's batch is joined.
            transition: Effect.flatMap(AcceptedResolutionWriter, (accepted) =>
              accepted.withBatch(
                Effect.gen(function* () {
                  const cleanupSupersededCanonical =
                    manager.prepareSourceTransition === undefined
                      ? Effect.void
                      : yield* manager.prepareSourceTransition({ ref: args.ref });
                  const materialization = yield* manager.materializeInstall({
                    ref: args.ref,
                    nativeInsertionEligible:
                      args.nativeInsertionEligible ??
                      desiredReachability(priorGraph, target).decision === "not-reached",
                    ...(args.force === undefined ? {} : { force: args.force }),
                  });
                  const resolution = yield* manager.acceptedResolution({
                    ref: args.ref,
                    materialization: Option.some(materialization),
                  });
                  const configuration =
                    args.ref.type === "hook" ? args.hookConfiguration : undefined;
                  const configuresDeclaration = args.declaration?.name === target.name;
                  if (args.declaration !== undefined) {
                    yield* declareMaterialization({
                      ref: args.ref,
                      name: args.declaration.name,
                      versionRange: args.declaration.versionRange,
                      resolution,
                      hookConfiguration: configuresDeclaration ? configuration : undefined,
                    });
                  }
                  if (configuration !== undefined && !configuresDeclaration) {
                    yield* (yield* SettingsWriter).setEntry("hook", target.name, (current) =>
                      Effect.succeed({
                        ...(current ?? { kind: "configuration" as const }),
                        configuration,
                      }),
                    );
                  }
                  yield* recordMaterialization({
                    ref: args.ref,
                    name: target.name,
                    resolution,
                    roundTrip: desiredReachability(priorGraph, target).decision === "not-reached",
                  });
                  const graph = yield* DesiredStateReader.graph;
                  const resulting = graph.nodes.find(
                    (node) => node.type === target.type && node.name === target.name,
                  );
                  // Rules and Knowledge deactivate through the same aggregate writer.
                  // Hook withdrawal still needs its explicit native declaration.
                  if (
                    resulting?.enabled === false &&
                    target.type !== "rule" &&
                    target.type !== "knowledge" &&
                    manager.materializeDeactivate !== undefined
                  ) {
                    yield* manager.materializeDeactivate({ target });
                  }
                  yield* cleanupSupersededCanonical;
                  const projectionWarnings = publishHere
                    ? yield* applyManagerProjectionPlans(
                        manager,
                        installProjectionOptions(priorGraph, priorAuthority, [args.ref]),
                      )
                    : NO_PROJECTION_WARNINGS;
                  return { materialization, projectionWarnings };
                }).pipe((settle) =>
                  manager.observedProjectionPlans === undefined ? settle : observePublished(settle),
                ),
              ),
            ),
            validate: () =>
              Effect.gen(function* () {
                if (args.enclosingClosure !== "pack") {
                  const installed = yield* manager.isInstalled({ target });
                  if (!installed) {
                    return yield* new LifecyclePostconditionViolated({
                      postcondition: "install-observable",
                      targetType: target.type,
                      targetName: target.name,
                    });
                  }
                }
                if (
                  args.declaration !== undefined &&
                  (manager.isConfigured !== undefined || manager.getConfiguredSource !== undefined)
                ) {
                  const configured = yield* isConfigured(manager, target);
                  if (!configured) {
                    return yield* new LifecyclePostconditionViolated({
                      postcondition: "install-declared",
                      targetType: target.type,
                      targetName: target.name,
                    });
                  }
                }
              }),
          }),
        );
        const change = classifyInstallChange({ installedBefore, footprint });
        const presentation =
          args.buildArtifact === undefined
            ? undefined
            : yield* observePublished(
                workspaceQuery(
                  args.buildArtifact({
                    change,
                    materialization: Option.some(transaction.materialization),
                  }),
                ),
              );
        const registryLifecycle = extensionRefRegistryLifecycle(args.ref);
        const artifact: JobStepArtifact | undefined =
          presentation === undefined
            ? undefined
            : {
                ...presentation,
                // A presenter that states its own previous version keeps it.
                ...(presentation.previousVersion !== undefined ||
                previousVersion === undefined ||
                previousVersion === presentation.version
                  ? {}
                  : { previousVersion }),
                change,
                ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
              };
        return {
          result: "success" as const,
          message: args.message ?? "Applied install operation",
          ...(artifact === undefined
            ? {
                disposition:
                  change === "unchanged" ? ("unchanged" as const) : ("committed" as const),
              }
            : { artifact }),
          ...(transaction.projectionWarnings.length === 0
            ? {}
            : { warnings: transaction.projectionWarnings }),
        } satisfies JobStepResult;
      }),
    );
  },
  (effect, _manager, args) =>
    Effect.mapError(effect, (failure) =>
      failure instanceof StepFailure ? failure : args.toStepFailure(failure),
    ),
);

/**
 * Build a PlannedJobStep for an install operation.
 *
 * The step keeps the manager's requirements and the transaction scope in its
 * `run` effect; the command boundary composes them once.
 */
export const buildInstallOperation = <
  TRef extends ExtensionRef,
  TMaterialization,
  F = never,
  R = never,
>(
  manager: InstallMaterialization<TRef, TMaterialization, CallerStepFailure<F>, R>,
  args: InstallOperationArgs<TRef, TMaterialization, F, R>,
  intent: "install" | "verify" = "install",
): PlannedJobStep<R | RecipeRequirements> => {
  const target = targetFromRef(args.ref);
  const companionPkgs = args.ref.refType === "registry" ? args.ref.packages : [];
  const lifecycleWarnings = extensionRefLifecycleWarnings(args.ref);
  const registryLifecycle = extensionRefRegistryLifecycle(args.ref);

  const base = {
    key: toStepKey(target),
    subjects: [target],
    label: toLabelWithCompanions(target, companionPkgs),
    materialPaths: sourceMaterialPaths(args.ref),
    ...(args.plannedArtifact === undefined
      ? { proposal: intent === "verify" ? ("unchanged" as const) : ("unknown" as const) }
      : { artifact: args.plannedArtifact }),
    run: runInstallOperation(manager, args, intent),
    ...(args.projectionOwners === undefined ? {} : { projectionOwners: args.projectionOwners }),
    ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
    ...(args.ref.refType === "workspace"
      ? {}
      : { packageSources: [plannedPackageSource(args.ref, { acquire: intent === "install" })] }),
    exposureRefs: [
      ...(args.ref.refType === "workspace" || intent === "verify" ? [] : [args.ref]),
      ...(args.projectionExposureRefs ?? []),
    ],
    ...(args.hookConfiguration === undefined
      ? {}
      : {
          executionPreferences: [
            { type: "hook" as const, name: target.name, configuration: args.hookConfiguration },
          ],
        }),
  };
  return lifecycleWarnings.length === 0
    ? ({ ...base, readiness: "ready" } satisfies PlannedJobStep<R | RecipeRequirements>)
    : ({
        ...base,
        readiness: "warn",
        warnings: lifecycleWarnings,
      } satisfies PlannedJobStep<R | RecipeRequirements>);
};

/** A direct, independently projected package can prove it needs no Registry
 * access. Recheck at execution with no authority to fall through to a write.
 * A shared writer must admit all its contributors together. */
export const planIndividualInstall = <
  TRef extends Extract<ExtensionRef, { readonly type: "skill" | "subagent" }>,
  TMaterialization,
  F = never,
  R = never,
>(
  manager: InstallMaterialization<TRef, TMaterialization, CallerStepFailure<F>, R>,
  args: InstallOperationArgs<TRef, TMaterialization, F, R>,
) =>
  Effect.gen(function* () {
    if (
      (args.ref.refType !== "registry" && args.ref.refType !== "local") ||
      args.sourceReplacements?.length
    )
      return buildInstallOperation(manager, args);
    const satisfied = yield* observeSatisfiedInstall(args, "plan").pipe(
      Effect.mapError((cause) =>
        installRefused({ category: cause.category, detail: cause.detail, cause }),
      ),
    );
    if (Option.isNone(satisfied)) return buildInstallOperation(manager, args);
    return buildInstallOperation(
      manager,
      args.plannedArtifact === undefined
        ? args
        : { ...args, plannedArtifact: { ...args.plannedArtifact, change: "unchanged" } },
      args.ref.refType === "registry" ? "verify" : "install",
    );
  });

/** Report only what selection established. No installation or native evidence is implied. */
export const buildUnchangedUpdateStep = (
  { ref, name, scope }: UnchangedResolution,
  source?: JobStepArtifact["source"],
): PlannedJobStep<never> & { readonly artifact: JobStepArtifact } => {
  const target = ref.type === "mcp-server" ? { type: ref.type, name } : targetFromRef(ref);
  const companionPkgs = ref.refType === "registry" ? ref.packages : [];
  const lifecycleWarnings = extensionRefLifecycleWarnings(ref);
  const registryLifecycle = extensionRefRegistryLifecycle(ref);
  const artifact: JobStepArtifact = {
    path: registrySourcePath(ref, scope),
    scope,
    change: "unchanged",
    ...(ref.refType === "registry" ? { version: ref.version } : {}),
    ...(source === undefined ? {} : { source }),
    ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
  };
  const base = {
    key: toStepKey(target),
    subjects: [target],
    label:
      target.type === "mcp-server" ? target.name : toLabelWithCompanions(target, companionPkgs),
    materialPaths: sourceMaterialPaths(ref),
    artifact,
    selectionOnly: true as const,
    run: Effect.succeed({
      result: "success",
      message: "Resolution unchanged",
      artifact,
    } satisfies JobStepResult),
    ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
  };
  return lifecycleWarnings.length === 0
    ? ({ ...base, readiness: "ready", message: "Resolution unchanged" } satisfies PlannedJobStep)
    : ({
        ...base,
        readiness: "warn",
        warnings: lifecycleWarnings,
      } satisfies PlannedJobStep);
};

/** The package content hash a workspace ref's own resolution computed, with its root. */
const listedSourceHash = (ref: ExtensionRef) =>
  ref.refType === "workspace" ? { root: ref.location, hash: ref.sourceHash } : undefined;

/**
 * Build a PlannedJobStep for `new` commands.
 *
 * A read-only preflight runs first. The transaction then snapshots the source
 * path, scaffolds it, seeds desired state, resolves the canonical package, and
 * materializes projections before validating the authored postcondition.
 */
export const buildAuthoredExtensionStep = <
  TRef extends ExtensionRef,
  TMaterialization,
  F = never,
  R = never,
>(
  manager: AuthorMaterialization<TRef, TMaterialization, CallerStepFailure<F>, R>,
  args: AuthoredExtensionOperationArgs<TRef, TMaterialization, F, R>,
): PlannedJobStep<R | RecipeRequirements> => {
  const target = args.target;

  return {
    key: toStepKey(target),
    subjects: [target],
    label: args.label ?? toLabel(target),
    readiness: "ready",
    ...(args.plannedArtifact === undefined
      ? { proposal: "created" as const }
      : { artifact: args.plannedArtifact }),
    run: Effect.gen(function* () {
      // The authored declaration and physical installation are observed together before
      // the transaction begins. The transition validates its writes independently.
      const aggregate =
        target.type === "hook" || target.type === "rule" || target.type === "knowledge";
      const { installedBefore, nativeInsertionEligible, priorAuthority } =
        yield* prepareWorkspaceRead(
          Effect.gen(function* () {
            if (args.allowConfiguredSourceTransition !== true) yield* manager.listMaterializable();
            const installedBefore = yield* manager.isInstalled({ target });
            const nativeInsertionEligible =
              args.nativeInsertionEligible === true &&
              args.enabled !== false &&
              desiredReachability(yield* DesiredStateReader.graph, target).decision ===
                "not-reached";
            const priorAuthority =
              aggregate && args.enabled !== false
                ? yield* captureAgentOutputAuthority()
                : undefined;
            return { installedBefore, nativeInsertionEligible, priorAuthority };
          }),
          "observations",
        );
      const inspectPublishedSource =
        manager.publishedPackageReadOnly === true &&
        args.enabled !== false &&
        args.materializeInstall === undefined;
      const acquire = Effect.gen(function* () {
        const ref = yield* prepareWorkspaceRead(args.readDeclaredPackage, "observations");
        if (
          ref.refType !== "workspace" ||
          ref.location !== args.location ||
          toStepKey(targetFromRef(ref)) !== toStepKey(target)
        ) {
          return yield* new ScaffoldedExtensionUnresolved({
            targetType: target.type,
            targetName: target.name,
          });
        }
        let materialization = Option.none<TMaterialization>();
        if (args.enabled !== false) {
          // The exact canonical read follows scaffolding. Nothing changes
          // that package before installation consumes the observed hash.
          const preparedSourceHash = listedSourceHash(ref);
          materialization =
            args.materializeInstall === undefined
              ? Option.some(
                  yield* manager.materializeInstall({
                    ref,
                    nativeInsertionEligible,
                    ...(preparedSourceHash === undefined ? {} : { preparedSourceHash }),
                  }),
                )
              : yield* args.materializeInstall(ref, {
                  nativeInsertionEligible,
                });
        } else if (args.settleInactive !== undefined) {
          materialization = yield* args.settleInactive;
        }
        return { ref, materialization };
      });
      const settlePublished = Effect.gen(function* () {
        const { ref, materialization } = yield* inspectPublishedSource
          ? prepareWorkspaceRead(acquire, "observations")
          : acquire;
        const resolution = yield* manager.acceptedResolution({ ref, materialization });
        yield* recordMaterialization({ ref, name: target.name, resolution });
        if (args.enabled !== false) {
          // Desired state is committed; render shared aggregate units once
          // from the complete contributor set.
          return {
            materialization,
            projectionWarnings: yield* applyManagerProjectionPlans(manager, {
              ...(priorAuthority === undefined ? {} : { priorAuthority }),
              nativeInsertionEligibleNames: new Set(
                aggregate &&
                  nativeInsertionEligible &&
                  args.allowConfiguredSourceTransition !== true
                  ? [target.name]
                  : [],
              ),
            }),
          };
        }
        return {
          materialization,
          projectionWarnings: NO_PROJECTION_WARNINGS,
        };
      });
      const { value: transaction, footprint } = yield* observeFootprint(
        runWorkspaceTransaction({
          targets: Array.from(new Set([args.location, ...(args.transactionTargets ?? [])])).sort(),
          transition: Effect.gen(function* () {
            if (args.preflight !== undefined) yield* args.preflight;
            yield* args.scaffold;
            yield* args.markAuthored;
            return yield* inspectPublishedSource
              ? withPublishedPackageReads(args.location, (observe) => observe(settlePublished))
              : settlePublished;
          }),
          validate: () =>
            Effect.gen(function* () {
              if (args.enabled !== false && !(yield* manager.isInstalled({ target }))) {
                return yield* new LifecyclePostconditionViolated({
                  postcondition: "new-observable",
                  targetType: target.type,
                  targetName: target.name,
                });
              }
              if (manager.getConfiguredSource !== undefined) {
                const configured = yield* manager.getConfiguredSource({ target });
                if (Option.isNone(configured)) {
                  return yield* new LifecyclePostconditionViolated({
                    postcondition: "new-declared",
                    targetType: target.type,
                    targetName: target.name,
                  });
                }
              }
            }),
        }),
      );
      const change = classifyInstallChange({ installedBefore, footprint });
      const presentation =
        args.buildArtifact === undefined
          ? undefined
          : yield* workspaceQuery(
              args.buildArtifact({ change, materialization: transaction.materialization }),
            );
      return {
        result: "success" as const,
        message: args.message,
        ...(presentation === undefined
          ? {
              disposition: change === "unchanged" ? ("unchanged" as const) : ("committed" as const),
            }
          : { artifact: { ...presentation, change } }),
      } satisfies JobStepResult;
    }).pipe(Effect.mapError(args.toStepFailure)),
  } satisfies PlannedJobStep<R | RecipeRequirements>;
};

// -----------------------------------------------------------------------------
// Materialize Operation
// -----------------------------------------------------------------------------

export interface MaterializeOperationArgs<
  TRef extends ExtensionRef,
  TMaterialization,
  F = never,
  R = never,
> extends StepFailureAdapter<F> {
  readonly ref: TRef;
  readonly desiredActivation?: boolean;
  readonly nativeInsertionEligiblePaths?: ReadonlySet<string>;
  /** Optional transition-rich label used by reconciliation previews. */
  readonly label?: string;
  /** Explicitly permit a workspace-authored relocation during reconciliation. */
  readonly allowWorkspaceSourceTransition?: boolean;
  /** Reacquire canonical content before projecting it. */
  readonly force?: boolean;
  /** Verify realized content inside the transaction before recording its resolution. */
  readonly validateMaterialized?: (args: {
    readonly materialization: TMaterialization;
  }) => Effect.Effect<void, CallerStepFailure<F>, R>;
  readonly buildArtifact?: (args: {
    readonly materialization: TMaterialization;
  }) => Effect.Effect<JobStepArtifact, CallerStepFailure<F>, R>;
  readonly message?: string;
  readonly warnings?: ReadonlyArray<string>;
}

/** A single Sync unit can run this materialization in the transaction that checks its native outputs. */
export type MaterializationStep<R> = PlannedJobStep<R> & {
  readonly materialize?: Effect.Effect<
    {
      readonly result: JobStepResult;
      readonly verify: Effect.Effect<void, StepFailure, R>;
    },
    StepFailure,
    R
  >;
};

const materializeAndRecord = Effect.fnUntraced(
  function* <TRef extends ExtensionRef, TMaterialization, F, R>(
    manager: SynchronizeMaterialization<TRef, TMaterialization, CallerStepFailure<F>, R>,
    args: MaterializeOperationArgs<TRef, TMaterialization, F, R>,
  ) {
    const target = targetFromRef(args.ref);
    const materialization = yield* (
      args.desiredActivation === false ? manager.acquireCanonical : manager.materializeInstall
    )({
      ref: args.ref,
      ...(args.nativeInsertionEligiblePaths === undefined
        ? {}
        : { nativeInsertionEligiblePaths: args.nativeInsertionEligiblePaths }),
      ...(args.force === undefined ? {} : { force: args.force }),
    });
    if (args.validateMaterialized !== undefined)
      yield* args.validateMaterialized({ materialization });
    const resolution = yield* manager.acceptedResolution({
      ref: args.ref,
      materialization: Option.some(materialization),
    });
    yield* recordMaterialization({ ref: args.ref, name: target.name, resolution });
    const verify = manager
      .isInstalled({
        target,
        ...(Option.isSome(resolution) ? { published: resolution.value.entry } : {}),
      })
      .pipe(
        Effect.flatMap((installed) =>
          installed
            ? Effect.void
            : new LifecyclePostconditionViolated({
                postcondition: "materialize-observable",
                targetType: target.type,
                targetName: target.name,
              }),
        ),
        Effect.mapError(args.toStepFailure),
      );
    const present = Effect.gen(function* () {
      const artifact =
        args.buildArtifact === undefined
          ? undefined
          : yield* workspaceQuery(args.buildArtifact({ materialization }));
      return {
        result: "success" as const,
        message: args.message ?? "Synced agent artifacts",
        ...(args.warnings?.length ? { warnings: args.warnings } : {}),
        ...(artifact === undefined ? { disposition: "committed" as const } : { artifact }),
      } satisfies JobStepResult;
    }).pipe(Effect.mapError(args.toStepFailure));
    return { verify, present };
  },
  (effect, _manager, args) => Effect.mapError(effect, args.toStepFailure),
);

export const buildMaterializeOperation = <
  TRef extends ExtensionRef,
  TMaterialization,
  F = never,
  R = never,
>(
  manager: SynchronizeMaterialization<TRef, TMaterialization, CallerStepFailure<F>, R>,
  args: MaterializeOperationArgs<TRef, TMaterialization, F, R>,
): MaterializationStep<R | RecipeRequirements> => {
  const apply = materializeAndRecord(manager, args);
  const target = targetFromRef(args.ref);
  const companionPkgs = args.ref.refType === "registry" ? args.ref.packages : [];
  const lifecycleWarnings = extensionRefLifecycleWarnings(args.ref);
  const registryLifecycle = extensionRefRegistryLifecycle(args.ref);

  return {
    key: toStepKey(target),
    subjects: [target],
    label: args.label ?? toLabelWithCompanions(target, companionPkgs),
    ...(lifecycleWarnings.length === 0
      ? { readiness: "ready" as const }
      : { readiness: "warn" as const, warnings: lifecycleWarnings }),
    materialPaths: sourceMaterialPaths(args.ref),
    ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
    ...(args.ref.refType === "workspace" || args.force !== true
      ? {}
      : { packageSources: [plannedPackageSource(args.ref)] }),
    ...(args.ref.refType === "workspace" || args.desiredActivation === false
      ? {}
      : { exposureRefs: [args.ref] }),
    proposal: "updated",
    materialize: Effect.flatMap(apply, ({ verify, present }) =>
      Effect.map(present, (result) => ({ result, verify })),
    ),
    // Sync, activation and agent membership have already claimed their documents.
    run: runWorkspaceTransaction({
      claimDefaultTargets: false,
      transition: apply,
      validate: ({ verify }) => verify,
    }).pipe(
      Effect.flatMap(({ present }) => present),
      Effect.mapError((failure) =>
        failure._tag === "StepFailure" ? failure : args.toStepFailure(failure),
      ),
    ),
  } satisfies MaterializationStep<R | RecipeRequirements>;
};

// -----------------------------------------------------------------------------
// Uninstall Operation
// -----------------------------------------------------------------------------

export interface UninstallOperationArgs<
  TTarget extends ExtensionTarget,
  TMaterialization,
  F = never,
  R = never,
> extends StepFailureAdapter<F> {
  readonly artifact?: JobStepArtifact;
  readonly target: TTarget;
  readonly nativeCleanup?: "selected" | "retain";
  /**
   * Declares that the target's canonical package could not be read. Uninstall
   * then removes the target's configuration and accepted resolution only, and
   * preserves canonical content it cannot verify.
   */
  readonly retirement?: UnreadablePackageRetirement;
  /** Presenter metadata computed from what the removal settled and withdrew. */
  readonly buildArtifact?: (args: {
    readonly settlement: UninstallSettlement;
    readonly unmaterialization: Option.Option<TMaterialization>;
  }) => Effect.Effect<JobStepArtifact, CallerStepFailure<F>, R>;
}

/** Why an uninstall target's canonical package could not be read. */
interface UnreadablePackageRetirement {
  /** Workspace path where the unreadable manifest was looked for. */
  readonly manifestPath: string;
  readonly reason: "missing" | "invalid";
}

/** What an uninstall settled: the declaration, and the canonical content. */
interface UninstallSettlement {
  readonly declaration: "removed" | "absent";
  readonly canonical:
    | "removed"
    | "absent"
    | "retained-by-pack"
    | "retained-by-component"
    | "preserved-authored"
    | "preserved-unowned"
    | "preserved-unreadable";
}

const uninstallSettlementMessage = (
  target: ExtensionTarget,
  settlement: UninstallSettlement,
): string => {
  const label = toLabel(target);
  if (settlement.declaration === "absent" && settlement.canonical === "absent") {
    return `${label} is already absent`;
  }
  switch (settlement.canonical) {
    case "absent":
      return `Unconfigured ${label}; no canonical package was present`;
    case "removed":
      return `Removed ${label}`;
    case "retained-by-component":
      return `Removed ${label}; retained its package for another selected component`;
    case "retained-by-pack":
      return `Unconfigured ${label}; retained its package because an installed pack still requires it`;
    case "preserved-authored":
      return `Unconfigured ${label}; preserved its workspace-authored source`;
    case "preserved-unowned":
      return `Unconfigured ${label}; preserved canonical content without an accepted source owner`;
    case "preserved-unreadable":
      return `Unconfigured ${label}; preserved its package because its manifest could not be read`;
  }
};

/**
 * Plain-language account of a registration-only removal: what was retired, why
 * its content could not be verified, what was left in place, and what the
 * operator can do about the remainder.
 */
const unreadablePackageWarning = (
  target: ExtensionTarget,
  retirement: UnreadablePackageRetirement,
): string =>
  `${toLabel(target)}: its package manifest ${retirement.reason === "missing" ? "is missing" : "cannot be read"} at ${retirement.manifestPath}, so AXM removed its configuration entry and accepted resolution and left its package content in place. Delete that content yourself once you no longer need it.`;

const retireMaterialization = Effect.fnUntraced(function* <
  TTarget extends ExtensionTarget,
  TMaterialization,
  F,
  R,
>(
  manager: Pick<
    UninstallMaterialization<TTarget, TMaterialization, F, R>,
    "withdrawnResolutionKeys"
  >,
  args: {
    readonly target: TTarget;
    readonly materialization: Option.Option<TMaterialization>;
  },
): Effect.fn.Return<void, F | WorkspaceLockfileMutationFailure, R | AcceptedResolutionWriter> {
  const writer = yield* AcceptedResolutionWriter;
  const keys = yield* manager.withdrawnResolutionKeys(args);
  yield* writer.removeAcceptedEntries(keys.map((key) => ({ type: args.target.type, key })));
});

/** Whether withdrawing `target` would retire an accepted resolution the lockfile holds. */
const retiresAcceptedResolution = Effect.fnUntraced(function* <
  TTarget extends ExtensionTarget,
  TMaterialization,
  F,
  R,
>(
  manager: Pick<
    UninstallMaterialization<TTarget, TMaterialization, F, R>,
    "withdrawnResolutionKeys"
  >,
  target: TTarget,
): Effect.fn.Return<boolean, F | StepFailure, R | LockfileReader> {
  const locks = yield* LockfileReader;
  const keys = yield* manager.withdrawnResolutionKeys({ target, materialization: Option.none() });
  for (const key of keys) {
    const accepted = yield* locks.entry(target.type, key).pipe(
      Effect.mapError(
        (cause) =>
          new StepFailure({
            category: "conflict",
            detail: `Accepted resolution could not be read for ${target.name}`,
            cause,
          }),
      ),
    );
    if (Option.isSome(accepted)) return true;
  }
  return false;
});

/**
 * Execute the uninstall sequence with retention check.
 *
 * If the target is still required by an installed pack:
 *   1. Remove settings entry
 *
 * If not required:
 *   1. Unmaterialize from disk
 *   2. Remove lockfile entry
 *   3. Remove settings entry
 */
const runUninstallOperation = Effect.fnUntraced(
  function* <TTarget extends ExtensionTarget, TMaterialization, F, R>(
    manager: UninstallMaterialization<TTarget, TMaterialization, CallerStepFailure<F>, R>,
    retentionPolicy: UninstallRetentionPolicy<F | StepFailure, R | DesiredStateReader>,
    args: UninstallOperationArgs<TTarget, TMaterialization, F, R>,
  ): Effect.fn.Return<JobStepResult, CallerStepFailure<F> | StepFailure, R | RecipeRequirements> {
    const transition = Effect.gen(function* () {
      const {
        priorAuthority,
        configuredSource,
        configured,
        stillRequiredByPack,
        mcpEntry,
        installed,
        canonical,
        unlocated,
        withdraw,
      } = yield* prepareWorkspaceRead(
        Effect.gen(function* () {
          const priorAuthority =
            args.target.type === "hook" ||
            args.target.type === "rule" ||
            args.target.type === "knowledge"
              ? yield* captureAgentOutputAuthority()
              : undefined;
          const configuredSource =
            manager.getConfiguredSource === undefined
              ? Option.none<string>()
              : yield* manager.getConfiguredSource({ target: args.target });
          // Without a configured query of its own, a target is configured exactly
          // when the source just read is present; nothing writes in between.
          const configured =
            manager.isConfigured === undefined
              ? Option.isSome(configuredSource)
              : yield* manager.isConfigured({ target: args.target });
          if (priorAuthority !== undefined && manager.observedProjectionPlans !== undefined) {
            const desired = yield* DesiredStateReader;
            const base = yield* desired.evaluate();
            const proposed = yield* desired.propose(
              base,
              settingsEntries[args.target.type].remove(base.inputs.settings, args.target.name),
            );
            // The manager's eager observation is the refusal; nothing consumes it.
            yield* manager.observedProjectionPlans(
              { priorAuthority, desiredGraph: proposed.graph },
              () => Effect.void,
            );
          }

          const stillRequiredByPack =
            args.retirement === undefined &&
            (yield* retentionPolicy.isRequiredByInstalledPack({ target: args.target }));
          const mcpEntry =
            stillRequiredByPack && args.target.type === "mcp-server"
              ? (yield* SettingsReader.entries("mcp-server"))[args.target.name]
              : undefined;
          const installed =
            args.retirement === undefined &&
            !stillRequiredByPack &&
            (yield* manager.isInstalled({ target: args.target }));
          const canonical = installed
            ? yield* acceptedCanonicalOwnership(args.target).pipe(
                Effect.mapError(
                  (cause) =>
                    new StepFailure({
                      category: "conflict",
                      detail: `Accepted package ownership could not be read for ${args.target.name}`,
                      cause,
                    }),
                ),
              )
            : Option.none();
          // An installed target AXM did not configure directly is withdrawn
          // through the desired route that reaches it. Without one, the removal
          // cannot locate what the target owns: content with no accepted
          // resolution is preserved as unowned, and an accepted resolution is
          // not retired, which would leave its package and outputs unowned.
          const unlocated =
            installed && Option.isNone(configuredSource) && Option.isNone(canonical);
          if (unlocated && (yield* retiresAcceptedResolution(manager, args.target))) {
            return yield* new StepFailure({
              category: "conflict",
              detail: `${toLabel(args.target)} is installed, but no desired route locates its accepted package; AXM left its state unchanged`,
              suggestions: [
                {
                  description: "Inspect workspace facts",
                  invocation: { command: ["lint"], arguments: [] },
                },
              ],
            });
          }
          const request = {
            target: args.target,
            nativeCleanup: args.nativeCleanup ?? "selected",
          } as const;
          const prepared =
            args.retirement === undefined &&
            !stillRequiredByPack &&
            (installed || configured) &&
            manager.prepareUninstall !== undefined
              ? yield* manager.prepareUninstall({ ...request, ...(installed ? { canonical } : {}) })
              : undefined;
          const withdraw = Effect.suspend(() =>
            manager.materializeUninstall({
              ...request,
              ...(prepared === undefined ? {} : { prepared }),
            }),
          );
          return {
            priorAuthority,
            configuredSource,
            configured,
            stillRequiredByPack,
            mcpEntry,
            installed,
            canonical,
            unlocated,
            withdraw,
          };
        }),
        "observations",
      );
      const applyProjections = () =>
        applyManagerProjectionPlans(
          manager,
          priorAuthority === undefined ? undefined : { priorAuthority },
        );

      if (args.retirement !== undefined) {
        // Nothing about the package can be verified, so only the registration
        // AXM itself wrote is removable. Canonical content stays untouched.
        yield* (yield* SettingsWriter).removeEntry(args.target.type, args.target.name);
        yield* retireMaterialization(manager, {
          target: args.target,
          materialization: Option.none(),
        });
        return {
          settlement: {
            declaration: "removed",
            canonical: "preserved-unreadable",
          } satisfies UninstallSettlement,
          unmaterialization: Option.none<TMaterialization>(),
          expectedInstalled: undefined,
          projectionWarnings: yield* applyProjections(),
        };
      }

      if (stillRequiredByPack) {
        const writer = yield* SettingsWriter;

        // Removing the direct acquisition route must retain the invocation
        // preferences of the connection still reached through a Pack.
        if (
          mcpEntry !== undefined &&
          mcpEntry.kind !== "inline" &&
          (mcpEntry.distribution !== undefined ||
            mcpEntry.bindings !== undefined ||
            mcpEntry.auth !== undefined)
        ) {
          yield* writer.setEntry("mcp-server", args.target.name, {
            kind: "configuration",
            ...(mcpEntry.distribution === undefined ? {} : { distribution: mcpEntry.distribution }),
            ...(mcpEntry.bindings === undefined ? {} : { bindings: mcpEntry.bindings }),
            ...(mcpEntry.auth === undefined ? {} : { auth: mcpEntry.auth }),
          });
        } else {
          yield* writer.removeEntry(args.target.type, args.target.name);
        }
        const graph = yield* DesiredStateReader.graph;
        const retained = graph.nodes.find(
          (node) => node.type === args.target.type && node.name === args.target.name,
        );
        if (retained?.enabled === true) yield* manager.materializeRetained({ target: args.target });
        return {
          settlement: {
            declaration: "removed",
            canonical: "retained-by-pack",
          } satisfies UninstallSettlement,
          unmaterialization: Option.none<TMaterialization>(),
          expectedInstalled: true,
          projectionWarnings: yield* applyProjections(),
        };
      }

      if (!installed) {
        if (configured) {
          // Configured extensions may still own native agent projections even
          // when they have no canonical managed package on disk.
          const withdrawn = yield* withdraw;
          const unmaterialization = Option.some(withdrawn);
          yield* (yield* SettingsWriter).removeEntry(args.target.type, args.target.name);
          yield* retireMaterialization(manager, {
            target: args.target,
            materialization: unmaterialization,
          });
          return {
            settlement: {
              declaration: "removed",
              canonical: "absent",
            } satisfies UninstallSettlement,
            unmaterialization,
            expectedInstalled: false,
            projectionWarnings: yield* applyProjections(),
          };
        }
        return {
          settlement: {
            declaration: "absent",
            canonical: "absent",
          } satisfies UninstallSettlement,
          unmaterialization: Option.none<TMaterialization>(),
          expectedInstalled: false,
          projectionWarnings: NO_PROJECTION_WARNINGS,
        };
      }

      const unmaterialization = Option.some(yield* withdraw);
      yield* (yield* SettingsWriter).removeEntry(args.target.type, args.target.name);
      yield* retireMaterialization(manager, {
        target: args.target,
        materialization: unmaterialization,
      });
      // The target has left the desired-state graph; re-render every shared
      // aggregate unit once so only reachable contributors remain.
      const projectionWarnings = yield* applyProjections();
      const authored = Option.match(configuredSource, {
        onNone: () =>
          Option.exists(canonical, (state) => state.desired.identity.authority === "workspace"),
        onSome: isWorkspaceSourceLocator,
      });
      const canonicalSettlement: UninstallSettlement["canonical"] = unlocated
        ? "preserved-unowned"
        : authored
          ? "preserved-authored"
          : Option.exists(canonical, (state) => state.sharedPackage === true)
            ? "retained-by-component"
            : "removed";
      return {
        projectionWarnings,
        unmaterialization,
        settlement: {
          declaration: "removed" as const,
          canonical: canonicalSettlement,
        } satisfies UninstallSettlement,
        expectedInstalled: authored || unlocated ? undefined : false,
      };
    });

    const result = yield* runWorkspaceTransaction({
      transition,
      validate: (outcome) =>
        Effect.gen(function* () {
          if (manager.isConfigured !== undefined || manager.getConfiguredSource !== undefined) {
            const remainsConfigured = yield* isConfigured(manager, args.target);
            const retainedMcpPreference =
              args.target.type === "mcp-server" &&
              outcome.settlement.canonical === "retained-by-pack" &&
              (yield* SettingsReader.entries("mcp-server"))[args.target.name]?.kind ===
                "configuration";
            if (remainsConfigured && !retainedMcpPreference) {
              return yield* new LifecyclePostconditionViolated({
                postcondition: "uninstall-remains-declared",
                targetType: args.target.type,
                targetName: args.target.name,
              });
            }
          }
          const installed = yield* manager.isInstalled({ target: args.target });
          // Uninstall can retain unselected native MCP entries. Their presence
          // does not invalidate the selected declaration and canonical retirement.
          const nativePresenceMayRemain =
            args.target.type === "mcp-server" && outcome.expectedInstalled === false;
          if (
            !nativePresenceMayRemain &&
            outcome.expectedInstalled !== undefined &&
            installed !== outcome.expectedInstalled
          ) {
            return yield* new LifecyclePostconditionViolated({
              postcondition: "uninstall-observed-state",
              targetType: args.target.type,
              targetName: args.target.name,
            });
          }
        }),
    });
    const warnings = [
      ...(args.retirement === undefined
        ? []
        : [unreadablePackageWarning(args.target, args.retirement)]),
      ...result.projectionWarnings,
    ];
    const artifact =
      args.buildArtifact === undefined
        ? args.artifact
        : yield* workspaceQuery(
            args.buildArtifact({
              settlement: result.settlement,
              unmaterialization: result.unmaterialization,
            }),
          );
    return {
      result: "success",
      message: uninstallSettlementMessage(args.target, result.settlement),
      ...(artifact === undefined
        ? {
            disposition:
              result.settlement.declaration === "absent"
                ? ("unchanged" as const)
                : ("committed" as const),
          }
        : { artifact }),
      ...(warnings.length === 0 ? {} : { warnings }),
    } satisfies JobStepResult;
  },
  (effect, _manager, _retentionPolicy, args) =>
    Effect.mapError(effect, (cause) =>
      cause instanceof StepFailure ? cause : args.toStepFailure(cause),
    ),
);

/**
 * Build a PlannedJobStep for an uninstall operation.
 *
 * The step keeps the manager's requirements and the transaction scope in its
 * `run` effect; the command boundary composes them once.
 */
export const buildUninstallOperation = <
  TTarget extends ExtensionTarget,
  TMaterialization,
  F = never,
  R = never,
>(
  manager: UninstallMaterialization<TTarget, TMaterialization, CallerStepFailure<F>, R>,
  retentionPolicy: UninstallRetentionPolicy<F | StepFailure, R | DesiredStateReader>,
  args: UninstallOperationArgs<TTarget, TMaterialization, F, R>,
): PlannedJobStep<R | RecipeRequirements> => {
  return {
    subjects: [args.target],
    label: toLabel(args.target),
    readiness: "ready",
    ...(args.artifact === undefined
      ? { proposal: "removed" as const }
      : { artifact: args.artifact }),
    run: runUninstallOperation(manager, retentionPolicy, args),
  } satisfies PlannedJobStep<R | RecipeRequirements>;
};
