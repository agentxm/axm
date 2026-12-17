import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import {
  WorkspaceInvariantFacts,
  aggregateOwnershipUnits,
  observeAgentOutputs,
  captureAgentOutputAuthority,
  nativePackageReferences,
  type AgentOutputInventory,
  type ProjectionInvariantFact,
} from "../projection/index.js";
import { nativeConfigObservationReason } from "../agent-adapters/index.js";
import {
  acceptedCanonicalObservation,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  lockfileDisplayPath,
  settingsDisplayPath,
  type CanonicalObservationStatus,
  type ExtensionTarget,
} from "../workspace-state/index.js";
import type {
  JobStepArtifact,
  JobStepArtifactReference,
  JobStepArtifactTarget,
} from "../operations/index.js";
import { proposeDesiredState, type DesiredStateProposal } from "./proposed-state.js";
import { syncRefused } from "./errors.js";
import {
  acceptedRowKey,
  acceptedRowReachability,
  sameSourceIdentity,
} from "../workspace-state/index.js";

/**
 * Describe retirement from the same proposed authority that decides retention.
 *
 * An owner that describes several removals inside one read phase may hand
 * each description what it has already observed there, so the description
 * reads it instead of observing again:
 *
 * - `canonical`: the target's own canonical observation over the current
 *   graph — only the path, status and shared-package verdict the artifact
 *   describes; `none` when the current graph holds no such node.
 * - `agentOutputs`: one inventory of agent-native outputs, observed with the
 *   same expected names this artifact derives from `proposal`; each call
 *   must yield values the artifact owns.
 * - `projectionFacts`: the read phase's frozen, unfiltered projection facts.
 *
 * Whatever is absent is observed here, as before.
 */
export const prepareUninstallArtifact = <E = never, R = never>(
  target: ExtensionTarget,
  proposal?: DesiredStateProposal,
  options?: {
    readonly nativeCleanup?: "selected" | "retain";
    readonly canonical?: Option.Option<{
      readonly path: string | undefined;
      readonly status: CanonicalObservationStatus;
      readonly sharedPackage: boolean;
    }>;
    readonly agentOutputs?: Effect.Effect<
      Pick<AgentOutputInventory, "diagnostics" | "outputs">,
      E,
      R
    >;
    readonly projectionFacts?: Effect.Effect<ReadonlyArray<ProjectionInvariantFact>>;
  },
) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const layout = yield* Ref.get(location.layout);
    const path = yield* Path.Path;
    const fs = yield* FileSystem.FileSystem;
    const locks = yield* LockfileReader;
    const state =
      proposal ??
      (yield* proposeDesiredState([{ kind: "remove", type: target.type, name: target.name }]));
    const before = state.before.nodes.find(
      (node) => node.type === target.type && node.name === target.name,
    );
    const after = state.after.nodes.find(
      (node) => node.type === target.type && node.name === target.name,
    );
    // The remaining graph still holds the removed node's source when another
    // node holds the same package from the same source, or when its accepted
    // row is reached, or may be, without it.
    const sourceRemainsDesired =
      before !== undefined &&
      (state.after.nodes.some(
        (node) => node.type === before.type && sameSourceIdentity(node.identity, before.identity),
      ) ||
        Option.exists(
          acceptedRowKey(before),
          (key) =>
            acceptedRowReachability(state.after, { type: before.type, key }).decision !==
            "not-reached",
        ));
    const canonical =
      options?.canonical ??
      Option.map(
        yield* acceptedCanonicalObservation({ type: target.type, name: target.name }),
        ({ observation, sharedPackage }) => ({
          path: observation.path,
          status: observation.status,
          sharedPackage: sharedPackage === true,
        }),
      );
    const settingsPath = settingsDisplayPath(location.scope);
    const lockPath = lockfileDisplayPath(location.scope);
    const targets: JobStepArtifactTarget[] = [];
    const references: JobStepArtifactReference[] = [];
    // Settings change when the removal withdraws a declaration, and equally
    // when it withdraws a configuration-only entry for a Pack-supplied member.
    if (
      before?.origins.some((origin) => origin.type === "settings") === true ||
      before?.preference !== undefined
    ) {
      targets.push({ path: settingsPath, change: "updated" });
    }
    const locked = yield* locks.entry(
      target.type,
      before === undefined
        ? target.name
        : Option.getOrElse(acceptedRowKey(before), () => target.name),
    );
    if (Option.isSome(locked) && after === undefined && !sourceRemainsDesired)
      targets.push({ path: lockPath, change: "updated" });
    if (Option.isSome(canonical) && canonical.value.path !== undefined) {
      const absolute = canonical.value.path;
      const relative = path.relative(location.baseDir, absolute);
      const present = yield* fs.exists(absolute).pipe(
        Effect.mapError((cause) =>
          syncRefused({
            category: "internal",
            detail: `Cannot inspect ${relative}`,
            cause,
          }),
        ),
      );
      if (!present)
        references.push({
          path: relative,
          state: "absent",
          reason: "canonical content is already absent",
        });
      else if (before?.identity.authority === "workspace")
        references.push({ path: relative, state: "retained", reason: "workspace-authored source" });
      else if (after !== undefined || sourceRemainsDesired || canonical.value.sharedPackage)
        references.push({
          path: relative,
          state: "retained",
          reason: "required by resulting desired state",
        });
      else if (canonical.value.status === "usable") {
        if (target.type === "mcp-server" || target.type === "hook" || target.type === "pack") {
          const retained = yield* nativePackageReferences({
            workspaceRoot: location.baseDir,
            nativeDirectoryInputs: location.nativeDirectoryInputs,
            scope: location.scope,
            packageRoot: absolute,
            ...(options?.nativeCleanup === "retain"
              ? {}
              : {
                  withdrawal: {
                    type: target.type,
                    name: target.name,
                    agentIds: yield* settings.configuredAgents,
                  },
                }),
          });
          if (retained.length > 0)
            return yield* syncRefused({
              category: "conflict",
              detail: `Cannot remove canonical package while retained native registrations reference it at ${retained.join(", ")}. Remove those exact registrations explicitly before uninstalling.`,
            });
        }
        targets.push({ path: relative, change: "removed" });
      } else
        references.push({
          path: relative,
          state: "unknown",
          reason: "canonical ownership or content could not be verified",
        });
    }
    const enabledNames = (type: "skill" | "subagent" | "mcp-server" | "hook") =>
      new Set(
        state.after.nodes
          .filter((node) => node.type === type && node.enabled)
          .map((node) => node.name),
      );
    const configuredAgents = yield* settings.configuredAgents;
    // A handed-over inventory may count other agents as desired: that changes
    // no observation, and this description reads no desired verdict.
    const inventory =
      options?.agentOutputs === undefined
        ? yield* observeAgentOutputs({
            types: [target.type],
            nativeDirectoryInputs: location.nativeDirectoryInputs,
            workspaceRoot: location.baseDir,
            scope: location.scope,
            desiredAgentIds: new Set(configuredAgents),
            expectedNames: {
              skill: enabledNames("skill"),
              subagent: enabledNames("subagent"),
              "mcp-server": enabledNames("mcp-server"),
              hook: enabledNames("hook"),
            },
            ...(yield* captureAgentOutputAuthority()),
            authoredSkills: { layout, entries: yield* settings.entries("skill") },
          })
        : yield* options.agentOutputs;
    for (const diagnostic of inventory.diagnostics) {
      if (diagnostic.extensionType !== target.type) continue;
      references.push({
        path: path.relative(location.baseDir, diagnostic.address.path),
        state: "unknown",
        reason: nativeConfigObservationReason(diagnostic),
      });
    }
    for (const output of inventory.outputs.filter(
      (output) =>
        output.extensionType === target.type &&
        (output.extensionName ?? output.entryName) === target.name,
    )) {
      if (target.type === "hook") continue;
      const relative = path.relative(
        location.baseDir,
        target.type === "mcp-server" ? output.containerPath : output.path,
      );
      if (output.ownership === "unowned")
        references.push({
          path: relative,
          state: "retained",
          reason: "native output is not AXM-owned",
        });
      else if (options?.nativeCleanup === "retain" && target.type === "mcp-server")
        references.push({
          path: relative,
          state: "retained",
          reason:
            "Lost Pack reachability does not authorize native cleanup; execution may remain active.",
        });
      else if (after?.enabled === true)
        references.push({
          path: relative,
          state: "retained",
          reason: "required by resulting desired state",
        });
      else if (
        target.type === "mcp-server" &&
        !output.claimantAgentIds.some((agentId) => configuredAgents.includes(agentId))
      )
        references.push({
          path: relative,
          state: "retained",
          reason: "Native registration is outside configured agents; execution may remain active.",
        });
      else
        targets.push(
          target.type === "mcp-server"
            ? {
                path: relative,
                change: "updated",
                unitId: "mcp-server:native-config-entry",
                entryName: target.name,
                agentIds: output.claimantAgentIds,
              }
            : { path: relative, change: "removed", agentIds: output.claimantAgentIds },
        );
    }
    const facts = yield* options?.projectionFacts ?? WorkspaceInvariantFacts.projectionFacts;
    const affected = before?.enabled !== after?.enabled;
    const projections = affected
      ? facts.filter(
          (fact) =>
            aggregateOwnershipUnits.some(
              (unit) => unit.type === target.type && unit.unitId === fact.subject.unitId,
            ) &&
            (fact.observation.status !== "missing" || after?.enabled === true),
        )
      : [];
    for (const fact of projections) {
      if (fact.observation.reasonCode === "invalid-ownership") continue;
      if (!targets.some((entry) => entry.path === fact.subject.path))
        targets.push({ path: fact.subject.path, change: "updated" });
    }
    const retainedByPacks = [
      ...new Set(
        after?.origins.flatMap((origin) => (origin.type === "pack" ? [origin.pack.fqn] : [])),
      ),
    ].sort();
    return {
      ...(retainedByPacks.length === 0 ? {} : { retainedByPacks }),
      path: targets[0]?.path ?? references[0]?.path ?? settingsPath,
      scope: location.scope,
      change: targets.length === 0 ? "unchanged" : "updated",
      targets,
      references,
      managedRegions: projections.flatMap(({ subject }) =>
        subject.owner === undefined
          ? []
          : [{ unitId: subject.unitId, path: subject.path, owner: subject.owner }],
      ),
    } satisfies JobStepArtifact;
  });
