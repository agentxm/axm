/**
 * A Pack resolution is unchanged only if every selected binding matches
 * and no prior member would be withdrawn. Keep selection warnings and
 * authority checks, without planning any installation or projection.
 * @experimental This API is unstable and may change without notice.
 */
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import {
  type JobStepArtifact,
  type JobStepResult,
  type Plan,
  type PlannedJobStep,
} from "@agentxm/workspace-kernel/operations";
import {
  buildUnchangedUpdateStep,
  unchangedResolution,
  StepFailureConversion,
  targetFromRef,
  type InstallStepRequirements,
  type UnchangedResolution,
} from "@agentxm/workspace-kernel/reconciliation";
import { normalizeReleaseAgeRecords } from "@agentxm/workspace-kernel/resolution";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";

import {
  requireUnchangedWorkspaceAuthority,
  type PackGraphSelection,
} from "../../install/graph-selection.js";
import { packTransitionGraphProblems } from "../graph-transition.js";
import { packMemberWithdrawals } from "./dropped-members.js";
import { type PackInstallIntent } from "./plan.js";

export interface SettledPackPlan {
  readonly keep: () => Plan<InstallStepRequirements>;
  readonly entries: ReadonlyArray<UnchangedResolution>;
}

export const planSettledPack = (args: {
  readonly intent: PackInstallIntent;
  readonly selection: PackGraphSelection;
}) =>
  Effect.gen(function* () {
    const { intent, selection } = args;
    if (intent.forceCanonical === true || selection.kind !== "selected")
      return Option.none<SettledPackPlan>();
    const entries: Array<UnchangedResolution> = [];
    for (const ref of selection.refs) {
      const entry = yield* unchangedResolution(
        ref.type === "pack"
          ? { ref, declaration: { name: ref.pack.name, versionRange: intent.versionRange } }
          : { ref },
      );
      if (Option.isNone(entry)) return Option.none<SettledPackPlan>();
      entries.push(entry.value);
    }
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
    const conversion = yield* StepFailureConversion;
    const location = yield* WorkspaceLocation;
    const keep = (): Plan<InstallStepRequirements> => {
      const children = entries.map((entry) => buildUnchangedUpdateStep(entry));
      const members = children.map((step) => ({
        id: step.key ?? step.label,
        label: step.label,
        changed: false,
        artifact: step.artifact,
      }));
      const packVersion = pack.refType === "registry" ? pack.version : undefined;
      const artifact: JobStepArtifact = {
        path: "pack graph",
        scope: location.scope,
        change: "unchanged",
        ...(packVersion === undefined ? {} : { version: packVersion }),
        members,
      };
      const result: JobStepResult = {
        result: "success",
        message: "Resolution unchanged",
        disposition: "unchanged",
        artifact,
      };
      const warnings = children.flatMap((step) =>
        step.readiness === "warn" ? [step.warnMessage] : [],
      );
      const base = {
        label: packIdentity,
        subjects: [{ type: "pack" as const, name: pack.pack.name }],
        artifact,
        settled: true as const,
        materialPaths: children.flatMap((step) => step.materialPaths ?? []),
        // The transition this unit stands for refuses when workspace source
        // authority moved since the graph was selected; so does this unit.
        run: requireUnchangedWorkspaceAuthority(pack, selection.authority.fingerprint).pipe(
          Effect.mapError(conversion.toStepFailure),
          Effect.as(result),
        ),
      };
      const step: PlannedJobStep<InstallStepRequirements> =
        warnings.length === 0
          ? { ...base, readiness: "ready", message: result.message }
          : { ...base, readiness: "warn", warnMessage: warnings.join("; ") };
      return {
        _tag: "Plan",
        name: `Keep ${pack.pack.name}`,
        description: Option.none(),
        jobs: [{ concurrency: 1, steps: [step] }],
        releaseAge: {
          evaluatedAt: DateTime.formatIso(intent.releaseAgeEvaluation.evaluatedAt),
          holdbacks: normalizeReleaseAgeRecords(selection.holdbacks),
          bypasses: normalizeReleaseAgeRecords(selection.bypasses),
        },
      };
    };
    return Option.some<SettledPackPlan>({ entries, keep });
  });
