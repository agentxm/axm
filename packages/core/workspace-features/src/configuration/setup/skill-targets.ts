/** The bundled skill occupies the same locations in confirmation and result. */
import { OFFICIAL_AXM_SKILL } from "@agentxm/extension-model/unstable/official-axm-skill";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import { inspectSkillAgentArtifact } from "@agentxm/extension-kinds/skills";
import {
  nativeAuthorityRoots,
  resolveNativeEntry,
  type NativeEntryAddress,
} from "@agentxm/workspace-kernel/locations";
import {
  captureNativeDirectoryInputs,
  resolveUserHome,
} from "@agentxm/workspace-kernel/workspace-state";
import type { SetupPlanRow } from "./initialization-interaction.js";
import { isConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { groupInstallTargetsByDirectory } from "@agentxm/workspace-kernel/materialization";
import { CodingAgentRepository } from "@agentxm/workspace-kernel/projection";
import { acquiredDisplayPath } from "@agentxm/workspace-kernel/workspace-state";

/** Where the bundled official skill's canonical package is shown to the user. */
export const bundledSkillDisplayPath = (scope: WorkspaceScope): string =>
  acquiredDisplayPath(
    scope,
    `${new URL(OFFICIAL_AXM_SKILL.registryUrl).host}/${OFFICIAL_AXM_SKILL.fqn}`,
  );

export const setupSkillTargets = (
  root: string,
  scope: WorkspaceScope,
  agents: ReadonlyArray<string>,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const repository = yield* CodingAgentRepository;
    const targets = yield* Effect.forEach(agents.filter(isConfigurableAgentId), (id) =>
      Effect.gen(function* () {
        const agent = yield* repository.get(id);
        const resolved = yield* agent.resolveEffectiveSkillsDir({ workspaceRoot: root, scope });
        return resolved._tag === "supported" ? [{ targetDir: resolved.dir, agentId: id }] : [];
      }),
    );
    return [
      {
        path: path.resolve(root, bundledSkillDisplayPath(scope)),
      },
      ...(yield* groupInstallTargetsByDirectory(targets.flat(), root)).map((target) => ({
        path: path.join(target.targetDir, OFFICIAL_AXM_SKILL.name),
        agentIds: target.agentIds,
      })),
    ];
  });

/** The native entry a setup plan resolved for each target path, keyed by its exact spelling. */
export type PlannedSkillEntries = ReadonlyArray<{
  readonly path: string;
  readonly entry: NativeEntryAddress;
}>;

/**
 * Plan native entries through the same admission check the bundled writer uses.
 *
 * Alongside the rows, `entries` holds frozen copies of the native entries this
 * planning resolved, each under the target path spelled exactly as planned.
 */
export const setupSkillPlanRows = (
  root: string,
  scope: WorkspaceScope,
  targets: Effect.Success<ReturnType<typeof setupSkillTargets>>,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const resolved: Array<{ readonly path: string; readonly entry: NativeEntryAddress }> = [];
    const canonical = targets.find((target) => !("agentIds" in target));
    if (canonical === undefined) return { rows: [], entries: [] satisfies PlannedSkillEntries };
    const nativeRoots = nativeAuthorityRoots(
      path,
      { workspaceRoot: root, scope },
      yield* captureNativeDirectoryInputs(yield* resolveUserHome()),
    );
    const rows = yield* Effect.forEach(targets, (target) =>
      Effect.gen(function* () {
        const base = {
          target: path.relative(root, target.path),
          ...(!("agentIds" in target) || target.agentIds.length === 0
            ? {}
            : { agentIds: target.agentIds }),
        };
        if (!("agentIds" in target)) {
          const entry = yield* resolveNativeEntry(target.path);
          resolved.push({ path: target.path, entry });
          return {
            ...base,
            action: entry.kind === "absent" ? "create" : "update",
            detail: { _tag: "bundledSkill" },
          } satisfies SetupPlanRow;
        }
        const inspected = yield* inspectSkillAgentArtifact({
          canonicalSkillSrcPath: path.join(canonical.path, "src"),
          targetDir: path.dirname(target.path),
          sanitizedName: "axm",
          baseDir: root,
          nativeRoots,
          nativeInsertionEligible: true,
        }).pipe(Effect.result);
        if (inspected._tag === "Failure") {
          if (
            inspected.failure._tag === "NativeLocationError" &&
            inspected.failure.reason === "unreadable"
          )
            return yield* inspected.failure;
          resolved.push({ path: target.path, entry: yield* resolveNativeEntry(target.path) });
          return {
            ...base,
            action: "blocked",
            change: "unchanged",
            detail: {
              _tag: "bundledSkill",
              reason:
                inspected.failure._tag === "SkillMaterializationFailed"
                  ? inspected.failure.detail
                  : inspected.failure.reason,
            },
          } satisfies SetupPlanRow;
        }
        const entry = inspected.success.address;
        resolved.push({ path: target.path, entry });
        const currentLink = inspected.success.state === "current" && entry.kind === "symlink";
        return {
          ...base,
          action: currentLink ? "in sync" : entry.kind === "absent" ? "create" : "update",
          detail: {
            _tag: "bundledSkill",
            ...(entry.kind === "directory"
              ? { reason: "Reconcile the existing copy with the bundled source" }
              : {}),
          },
        } satisfies SetupPlanRow;
      }),
    );
    const entries: PlannedSkillEntries = Object.freeze(
      resolved.map(({ path: targetPath, entry }) =>
        Object.freeze({ path: targetPath, entry: Object.freeze({ ...entry }) }),
      ),
    );
    return { rows, entries };
  });
