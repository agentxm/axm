/**
 * A Pack graph found already current, planned as one settled unit.
 *
 * A Pack is current when the graph an update selected for it re-declares, ref
 * by ref, the accepted resolutions an observation made before planning found
 * settled in place, the transition would withdraw no accepted member, and
 * the graph carries no problem the transition would refuse it for. A
 * Pack that comes or has a member from any source but a Registry, or that has
 * an MCP connection member, is never current here: MCP connections have no
 * settled predicate.
 * Such a Pack is not planned through `planPackInstall`: it becomes one step
 * with the Pack graph unit's label and readiness that acquires, exposes and
 * writes nothing. Under the workspace lock its run only repeats the workspace
 * source authority check the transition would make before reporting the Pack
 * and every member unchanged.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { combineNativeLocationOutcomes } from "@agentxm/workspace-kernel/locations";
import {
  type JobStepArtifact,
  type JobStepResult,
  type Plan,
  type PlannedJobStep,
} from "@agentxm/workspace-kernel/operations";
import {
  buildSettledInstallStep,
  extensionRefRegistryLifecycle,
  registrySourceArtifact,
  registrySourcePath,
  settledInstallFor,
  StepFailureConversion,
  targetFromRef,
  type InstallStepRequirements,
  type SettledInstall,
  type SettledInstalls,
} from "@agentxm/workspace-kernel/reconciliation";
import { normalizeReleaseAgeRecords } from "@agentxm/workspace-kernel/resolution";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";

import {
  requireUnchangedWorkspaceAuthority,
  type PackGraphSelection,
} from "../../install/graph-selection.js";
import { packTransitionGraphProblems } from "../graph-transition.js";
import { packMemberWithdrawals } from "./dropped-members.js";
import { packInstallCoverage, type PackInstallIntent } from "./plan.js";

/** A Pack planned settled and the entries the lock-time observation repeats for it. */
export interface SettledPackPlan {
  readonly plan: Plan<InstallStepRequirements>;
  /** The Pack's own entry first, then one per member, in selection order. */
  readonly entries: ReadonlyArray<SettledInstall>;
}

/**
 * The settled entry for each ref of a selected Pack graph, in order, when
 * every one of them is settled: a Registry ref other than an MCP connection
 * that re-declares an accepted resolution `settled` records. The Pack ref
 * re-declares the Pack's own settings declaration; a member declares nothing.
 */
const settledEntriesFor = (
  intent: PackInstallIntent,
  selection: Extract<PackGraphSelection, { readonly kind: "selected" }>,
  settled: SettledInstalls,
) =>
  Effect.gen(function* () {
    const entries: Array<SettledInstall> = [];
    for (const ref of selection.refs) {
      if (ref.refType !== "registry" || ref.type === "mcp-server") return Option.none();
      const entry = yield* settledInstallFor(
        settled,
        ref.type === "pack"
          ? { ref, declaration: { name: ref.pack.name, versionRange: intent.versionRange } }
          : { ref },
      );
      if (Option.isNone(entry)) return Option.none();
      entries.push(entry.value);
    }
    return Option.some<ReadonlyArray<SettledInstall>>(entries);
  });

/**
 * The artifact a Pack member step reports for a member it finds satisfied:
 * its acquired package unchanged, its Registry lifecycle, and, for any member
 * but the Pack, the native locations observed; a Skill or Subagent also names
 * the agents whose outcomes were observed.
 */
const settledMemberArtifact = (ref: ExtensionRef, entry: SettledInstall): JobStepArtifact => {
  const registryLifecycle = extensionRefRegistryLifecycle(ref);
  const { agentOutcomes, nativeLocations } = entry.observation;
  return {
    ...registrySourceArtifact({ ref, scope: entry.scope, change: "unchanged" }),
    ...(ref.type === "pack" ? {} : { nativeLocations }),
    ...(ref.type === "skill" || ref.type === "subagent"
      ? { agents: agentOutcomes.map(({ agentId }) => agentId) }
      : {}),
    ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
  };
};

/**
 * Plan a selected Pack graph as one settled unit when it is already current,
 * or nothing when it must be planned through `planPackInstall`.
 *
 * It is current when every ref of the selection, the Pack first and then each
 * member, is a Registry ref other than an MCP connection whose accepted
 * resolution `settled` records as settled and the ref re-declares; when the
 * transition would withdraw no accepted member; when the graph the selection
 * proposes carries no problem the transition's postcondition would hold
 * against the Pack or one of its members; and, for a Pack with a Rule or
 * Knowledge member, when `instructionsReady` reports that instruction
 * reconciliation may proceed, since their planners refuse otherwise. A
 * reinstall is never current. A failure to read whether a member would be
 * withdrawn plans the Pack, so its planner reports the failure.
 */
export const planSettledPack = <R>(args: {
  readonly intent: PackInstallIntent;
  readonly selection: PackGraphSelection;
  readonly settled: SettledInstalls;
  readonly instructionsReady: Effect.Effect<boolean, never, R>;
}) =>
  Effect.gen(function* () {
    const { intent, selection } = args;
    if (intent.forceCanonical === true || selection.kind !== "selected")
      return Option.none<SettledPackPlan>();
    const entries = yield* settledEntriesFor(intent, selection, args.settled);
    if (Option.isNone(entries)) return Option.none<SettledPackPlan>();
    const withdrawals = yield* packMemberWithdrawals({
      pack: intent.packToInstall,
      graph: selection.authority.graph,
      refs: selection.refs,
    }).pipe(Effect.option);
    if (Option.isNone(withdrawals) || withdrawals.value.dropped.length > 0)
      return Option.none<SettledPackPlan>();
    const pack = intent.packToInstall;
    const packIdentity = `${pack.owner}/packs/${pack.name}`;
    // The transition would refuse a graph that still carries one of these.
    if (
      packTransitionGraphProblems(selection.proposedGraph.problems, {
        packIdentities: [packIdentity],
        members: selection.refs.flatMap((ref) => (ref.type === "pack" ? [] : [targetFromRef(ref)])),
      }).length > 0
    )
      return Option.none<SettledPackPlan>();
    if (
      selection.refs.some((ref) => ref.type === "rule" || ref.type === "knowledge") &&
      !(yield* args.instructionsReady)
    )
      return Option.none<SettledPackPlan>();

    const conversion = yield* StepFailureConversion;
    const location = yield* WorkspaceLocation;
    const { refs } = selection;
    const graph = selection.authority.graph;
    // Each member keeps the key, label and readiness of its own settled step
    // and reports the artifact its member step reports when it finds the
    // member satisfied: the acquired package, and for a member that projects
    // for agents, the agents and native locations the observation found.
    const children = refs.flatMap((ref, index) => {
      const entry = entries.value[index];
      return entry === undefined
        ? []
        : [
            {
              ref,
              step: buildSettledInstallStep({ ref, settled: entry }),
              artifact: settledMemberArtifact(ref, entry),
            },
          ];
    });
    const members = children.map(({ step, artifact }) => ({
      id: step.key ?? step.label,
      label: step.label,
      changed: false,
      artifact,
    }));
    // The agents the unit covers: those of each covered member that reports agents.
    const covered = children.flatMap(({ ref, artifact }) =>
      packInstallCoverage(ref) === "eligible" && artifact.agents !== undefined
        ? [artifact.agents]
        : [],
    );
    const agents = [...new Set(covered.flat())];
    const packVersion = pack.refType === "registry" ? pack.version : undefined;
    const artifact: JobStepArtifact = {
      path: "pack graph",
      scope: location.scope,
      change: "unchanged",
      fileCount: refs.length,
      targets: refs.map((ref) => {
        const target = targetFromRef(ref);
        return {
          path: registrySourcePath(ref, location.scope),
          change: graph.nodes.some((node) => node.type === target.type && node.name === target.name)
            ? "updated"
            : "created",
        };
      }),
      ...(packVersion === undefined ? {} : { version: packVersion }),
      nativeLocations: combineNativeLocationOutcomes(
        entries.value.flatMap((entry) => entry.observation.nativeLocations),
      ),
      members,
      ...(covered.length === 0 ? {} : { agents }),
    };
    const result: JobStepResult = {
      result: "success",
      message: `Installed ${packIdentity} and ${refs.length - 1} pack member${refs.length === 2 ? "" : "s"}`,
      disposition: "unchanged",
      artifact,
    };
    const warnings = children.flatMap(({ step }) =>
      step.readiness === "warn" ? [step.warnMessage] : [],
    );
    // The unit is the Pack's although its label does not name it as a key
    // would, so the agent outcomes of the Pack are projected onto it.
    const settled: NonNullable<PlannedJobStep["settled"]> = {
      members: refs.flatMap((ref) =>
        ref.type === "pack" ? [] : [{ type: ref.type, name: extensionRefName(ref) }],
      ),
    };
    const base = {
      label: packIdentity,
      subjects: [{ type: "pack" as const, name: pack.pack.name }],
      artifact,
      settled,
      // The transition this unit stands for refuses when workspace source
      // authority moved since the graph was selected; so does this unit.
      run: requireUnchangedWorkspaceAuthority(pack, selection.authority.fingerprint).pipe(
        Effect.mapError(conversion.toStepFailure),
        Effect.as(result),
      ),
    };
    const step: PlannedJobStep<InstallStepRequirements> =
      warnings.length === 0
        ? { ...base, readiness: "ready" }
        : { ...base, readiness: "warn", warnMessage: warnings.join("; ") };
    return Option.some<SettledPackPlan>({
      plan: {
        _tag: "Plan",
        name: `Keep ${pack.pack.name}`,
        description: Option.none(),
        jobs: [{ concurrency: 1, steps: [step] }],
        releaseAge: {
          evaluatedAt: DateTime.formatIso(intent.releaseAgeEvaluation.evaluatedAt),
          holdbacks: normalizeReleaseAgeRecords(selection.holdbacks),
          bypasses: normalizeReleaseAgeRecords(selection.bypasses),
        },
      },
      entries: entries.value,
    });
  });
