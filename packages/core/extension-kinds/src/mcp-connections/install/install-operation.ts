import type { NativeDirectoryInputs } from "@agentxm/workspace-kernel/locations";
/**
 * The MCP server installation operation: use the MCP manager to acquire the
 * package, select and bind its invocation, declare the accepted resolution
 * and settings entry, and project the connection into configured agents.
 *
 * The MCP manager serves it as its `installConnection` member, which is how
 * the kernel's reconciliation and Pack member steps install a connection;
 * this kind's install plan and authored-package realization call it directly.
 * Requirements stay in `R` and failures stay typed in `E`; the caller
 * composes the layer and renders the failure.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Option from "effect/Option";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import {
  selectMcpDistribution,
  resolveMcpInvocation,
  readMcpServerManifestAt,
  syncManifestMcpServerToAgents,
  syncPluginMcpServerToAgents,
  type McpServerSyncOutcome,
} from "@agentxm/workspace-kernel/agent-adapters";
import { CodingAgentRepository, currentMcpOutput } from "@agentxm/workspace-kernel/projection";
import {
  desiredReachability,
  prepareWorkspaceRead,
  registryEntrySelects,
  AcceptedResolutionWriter,
  MaterializedTreeInvalid,
  DesiredStateReader,
  DesiredStateWriter,
  LockfileReader,
  SettingsReader,
  SettingsWriter,
  WorkspaceLocation,
  capturedManifestFor,
  computeExtensionPathsForLayout,
  lockEntryVersion,
  McpSourceKey,
  type McpServerLockEntry,
  type McpServerEntry,
} from "@agentxm/workspace-kernel/workspace-state";
import { appendWarningsToMessage, type JobStepResult } from "@agentxm/workspace-kernel/operations";
import { isWorkspaceFootprint, readFootprint } from "@agentxm/workspace-kernel/settlement";
import { classifyInstallChange } from "@agentxm/workspace-kernel/reconciliation";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import type { McpServerManifest } from "@agentxm/extension-model/unstable/mcps/manifest-schema";
import {
  McpConnectionManager,
  type ExtensionManagerFailure,
  type InstallMcpServerOperation,
  type McpConnectionInstallRequirements,
} from "@agentxm/workspace-kernel/materialization";
import {
  agentConfigTargets,
  mcpServerArtifact,
  mcpSettingsTarget,
  mcpSourceTarget,
} from "../artifact.js";
import { McpAgentSyncRefused, McpConfigurationRefused } from "../errors.js";
import { requestedMcpSourceIdentity } from "../source-identity.js";

const isNothingRunnableManifest = (manifest: Option.Option<McpServerManifest>): boolean =>
  Option.match(manifest, {
    onNone: () => false,
    onSome: (value) =>
      (value.server.packages === undefined || value.server.packages.length === 0) &&
      (value.server.remotes === undefined || value.server.remotes.length === 0),
  });

/** Freeze a decoded value and everything it holds. */
const freezeDecoded = (value: unknown, visited: WeakSet<object>): void => {
  if (typeof value !== "object" || value === null || visited.has(value)) return;
  visited.add(value);
  for (const child of Object.values(value)) freezeDecoded(child, visited);
  Object.freeze(value);
};

/**
 * The canonical manifest this install decoded, frozen in place: selection,
 * binding and every name's agent projection read this one value.
 */
const frozenManifest = (manifest: McpServerManifest): McpServerManifest => {
  freezeDecoded(manifest, new WeakSet());
  return manifest;
};

interface AgentOutcome {
  readonly agentId: ConfigurableAgentId;
  readonly outcome: McpServerSyncOutcome;
}

interface AgentSyncSummary {
  readonly status: "green" | "degraded";
  readonly details: ReadonlyArray<string>;
  readonly warnings: ReadonlyArray<string>;
  readonly outcomes: ReadonlyArray<AgentOutcome>;
}

const formatAgentSyncWarning = (
  serverName: string,
  outcomes: ReadonlyArray<AgentOutcome>,
): string => {
  const warningMessage = outcomes
    .map(({ agentId, outcome }) =>
      outcome._tag === "success" ? `${agentId}:success` : `${agentId}:${outcome.reason}`,
    )
    .join(", ");

  return `MCP agent sync warnings for ${serverName}: ${warningMessage}`;
};

const summarizeAgentSync = (
  outcomes: ReadonlyArray<AgentOutcome>,
  warnings: ReadonlyArray<string>,
): AgentSyncSummary => {
  const degraded = outcomes.some(({ outcome }) => outcome._tag === "failed");
  const details = outcomes.map(({ agentId, outcome }) => `${agentId}:${outcome._tag}`);

  return {
    status: degraded ? "degraded" : "green",
    details,
    warnings,
    outcomes,
  };
};

const syncConfiguredAgentsOnInstall = (args: {
  readonly unknownConfiguredAgentIds: ReadonlyArray<string>;
  readonly configuredAgentIds: ReadonlyArray<ConfigurableAgentId>;
  readonly wsBaseDir: string;
  readonly nativeDirectoryInputs: NativeDirectoryInputs;
  readonly scope: "project" | "user";
  readonly strict: boolean;
  readonly serverName: string;
  readonly canonicalPath: string;
  readonly nothingRunnable: boolean;
  readonly enabled: boolean;
  readonly entry: McpServerEntry;
  /** The canonical manifest this install already decoded, when it read one. */
  readonly manifest: Option.Option<McpServerManifest>;
}) =>
  Effect.gen(function* () {
    const warnings: Array<string> = [];
    const { unknownConfiguredAgentIds, configuredAgentIds } = args;
    if (unknownConfiguredAgentIds.length > 0) {
      warnings.push(`Skipping unknown configured agents: ${unknownConfiguredAgentIds.join(", ")}`);
    }

    let outcomes: ReadonlyArray<AgentOutcome>;
    if (args.nothingRunnable) {
      outcomes = configuredAgentIds.map((agentId) => ({
        agentId,
        outcome: {
          _tag: "nothing-runnable",
          reason: "manifest server has no packages or remotes",
        },
      }));
    } else {
      const syncArgs = {
        agentIds: configuredAgentIds,
        workspaceRoot: args.wsBaseDir,
        nativeDirectoryInputs: args.nativeDirectoryInputs,
        scope: args.scope,
        serverName: args.serverName,
        canonicalPath: args.canonicalPath,
        enabled: args.enabled,
        ...(args.entry.distribution === undefined ? {} : { distribution: args.entry.distribution }),
        ...(args.entry.bindings === undefined ? {} : { bindings: args.entry.bindings }),
        ...(args.entry.auth === undefined ? {} : { auth: args.entry.auth }),
      };
      const synced = yield* args.entry.kind === "sourced" &&
      args.entry.nativeComponent !== undefined
        ? syncPluginMcpServerToAgents({
            ...syncArgs,
            source: args.entry.source,
            nativeComponent: args.entry.nativeComponent,
          })
        : syncManifestMcpServerToAgents(
            Option.isSome(args.manifest)
              ? { ...syncArgs, manifest: args.manifest.value }
              : syncArgs,
          );
      outcomes = configuredAgentIds.map((agentId, index) => ({
        agentId,
        outcome: synced[index] ?? {
          _tag: "failed" as const,
          reason: "Agent sync returned no outcome",
        },
      }));
    }

    const failed = Array.filter(outcomes, ({ outcome }) => outcome._tag === "failed");
    if (args.strict && failed.length > 0) {
      return yield* new McpAgentSyncRefused({
        serverName: args.serverName,
        fault: "failed",
        agentIds: failed.map(({ agentId }) => agentId),
      });
    }

    const warningOutcomes = Array.filter(
      outcomes,
      ({ outcome }) =>
        outcome._tag === "unsupported" ||
        outcome._tag === "nothing-runnable" ||
        outcome._tag === "needs-input" ||
        outcome._tag === "failed",
    );
    if (warningOutcomes.length > 0) {
      warnings.push(formatAgentSyncWarning(args.serverName, warningOutcomes));
    }

    return {
      ...summarizeAgentSync(outcomes, warnings),
      current: outcomes.flatMap(({ agentId, outcome }) =>
        args.enabled && outcome._tag === "success"
          ? [currentMcpOutput(args.serverName, agentId, args.entry.auth)]
          : [],
      ),
    };
  });

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

/** Install a selected, symbolically bound connection and project it to configured hosts. */
export const installMcpServer: (
  op: InstallMcpServerOperation,
) => Effect.Effect<
  Extract<JobStepResult, { readonly result: "success" }>,
  ExtensionManagerFailure,
  McpConnectionManager | McpConnectionInstallRequirements
> = (op) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const settingsWriter = yield* SettingsWriter;
    const lockfile = yield* LockfileReader;
    const desiredStateReader = yield* DesiredStateReader;
    const desiredStateWriter = yield* DesiredStateWriter;
    const accepted = yield* AcceptedResolutionWriter;
    const manager = yield* McpConnectionManager;
    const layout = yield* Ref.get(location.layout);
    const path = yield* Path.Path;
    const { ref } = op.args;
    const localName = op.args.declaration?.name ?? op.args.localName ?? ref.server.name;
    // Everything from here on that durably changes the workspace records a
    // footprint; the change this install reports is classified from it.
    const footprintBefore = (yield* readFootprint).length;

    const strictAgentSync = Option.getOrElse(op.args.strictAgentSync ?? Option.none(), () => false);
    const requestedIdentity = yield* requestedMcpSourceIdentity(ref);
    const { desiredGraph, acceptedEntry } = yield* prepareWorkspaceRead(
      Effect.gen(function* () {
        const desiredGraph = yield* desiredStateReader.graph();
        const acceptedEntry =
          ref.refType === "registry"
            ? yield* lockfile.entry("mcp-server", McpSourceKey.encode(requestedIdentity))
            : Option.none<McpServerLockEntry>();
        return { desiredGraph, acceptedEntry };
      }),
      "documents",
    );
    const firstDeclaration =
      desiredReachability(desiredGraph, { type: "mcp-server", name: localName }).decision ===
      "not-reached";
    const sourceKey = op.args.sourceKey ?? McpSourceKey.encode(requestedIdentity);
    const existingClosure = desiredGraph.mcpSourceClosures.find((closure) =>
      McpSourceKey.equals(closure.key, sourceKey),
    );
    const facts = yield* manager.materializeInstall({
      ref,
      force: op.args.force,
      nativeInsertionEligible: op.args.nativeInsertionEligible ?? firstDeclaration,
    });
    const resolution = yield* manager.acceptedResolution({
      ref,
      materialization: Option.some(facts),
    });
    const canonicalPath =
      ref.refType === "workspace"
        ? ref.location
        : computeExtensionPathsForLayout(path.join, layout, ref, "mcps", ref.name).canonicalPath;
    // Connection installation also publishes its own resolution. Compare the
    // acquired bytes before binding the invocation or replacing the lock row.
    if (
      op.args.expectedTreeIntegrity !== undefined &&
      !Option.contains(facts.treeIntegrity, op.args.expectedTreeIntegrity)
    )
      return yield* new MaterializedTreeInvalid({
        root: canonicalPath,
        category: "conflict",
        reason: "The available local source does not reproduce the accepted content",
      });
    const lockEntry = Option.getOrUndefined(resolution)?.entry;
    const resolutionKey = Option.getOrUndefined(resolution)?.key;
    const nativeComponent =
      ref.refType === "local" || ref.refType === "git-hosted" ? ref.nativeComponent : undefined;
    // A kept accepted tree's manifest is the decode its observation made at
    // this same root; any other install reads the manifest it acquired.
    const manifest: Option.Option<McpServerManifest> =
      nativeComponent !== undefined
        ? Option.none()
        : yield* Option.match(
            capturedManifestFor(path, facts.capturedManifest, canonicalPath, "mcp-server"),
            {
              onSome: (kept) => Effect.succeed(Option.some(kept)),
              onNone: () =>
                Effect.map(readMcpServerManifestAt(canonicalPath), Option.map(frozenManifest)),
            },
          );
    const nothingRunnable = isNothingRunnableManifest(manifest);
    const currentMcpServers = yield* settings.entries("mcp-server");
    const currentEntry = currentMcpServers[localName];
    if (currentEntry?.kind === "inline")
      return yield* new McpConfigurationRefused({
        localName,
        reason: "An inline connection already owns this local name",
      });
    const installedBefore =
      desiredGraph.nodes.some((node) => node.type === "mcp-server" && node.name === localName) ||
      currentEntry !== undefined;
    const requestedDistribution = op.args.distribution ?? currentEntry?.distribution;
    const bindings = op.args.bindings ?? currentEntry?.bindings;
    const auth = op.args.auth ?? currentEntry?.auth;
    if (Option.isNone(manifest) && nativeComponent === undefined) {
      return yield* new McpConfigurationRefused({
        localName,
        reason: "Acquired manifest is missing",
      });
    }
    const unfinishedAuthoredDefinition =
      ref.refType === "workspace" &&
      nothingRunnable &&
      requestedDistribution === undefined &&
      op.args.distributionId === undefined;
    const selected =
      unfinishedAuthoredDefinition || Option.isNone(manifest)
        ? undefined
        : selectMcpDistribution({
            manifest: manifest.value,
            selector: requestedDistribution,
            id: op.args.distributionId,
            allowUnambiguous:
              op.args.authorizeDistributionSelection === true ||
              op.args.declaration !== undefined ||
              firstDeclaration,
          });
    if (selected?._tag === "blocked") {
      return yield* new McpConfigurationRefused({ localName, reason: selected.reason });
    }
    const preferences = {
      ...(selected === undefined ? {} : { distribution: selected.candidate.selector }),
      ...(bindings === undefined ? {} : { bindings }),
      ...(auth === undefined ? {} : { auth }),
    };
    const invocation = Option.isSome(manifest)
      ? resolveMcpInvocation({ manifest: manifest.value, ...preferences })
      : undefined;
    if (!unfinishedAuthoredDefinition && invocation?._tag === "blocked") {
      return yield* new McpConfigurationRefused({ localName, reason: invocation.reason });
    }
    const projectionNames =
      nativeComponent !== undefined ||
      (ref.refType === "registry" &&
        Option.isSome(acceptedEntry) &&
        !registryEntrySelects(acceptedEntry.value, ref))
        ? [...new Set([...(existingClosure?.localNames ?? []), localName])].sort()
        : [localName];
    // A shared source update must remain valid for every alias before any declaration changes.
    for (const projectionName of projectionNames) {
      if (projectionName === localName || Option.isNone(manifest)) continue;
      const entry = currentMcpServers[projectionName];
      const alias = resolveMcpInvocation({
        manifest: manifest.value,
        distribution: entry?.distribution,
        bindings: entry?.bindings,
        auth: entry?.auth,
      });
      if (alias._tag === "blocked")
        return yield* new McpConfigurationRefused({
          localName: projectionName,
          reason: alias.reason,
        });
    }
    const enabled = currentEntry?.enabled ?? true;
    const settingsEntry: McpServerEntry = {
      kind: "sourced",
      source: ref.refType === "workspace" ? "workspace" : printSourceParams(ref.source),
      ...preferences,
      ...(nativeComponent === undefined ? {} : { nativeComponent }),
      enabled,
    };
    const writeEffect =
      op.args.declaration === undefined
        ? Effect.gen(function* () {
            if (lockEntry !== undefined)
              yield* accepted.setAccepted(
                "mcp-server",
                resolutionKey ?? ref.server.name,
                lockEntry,
              );
            const nextEntry: McpServerEntry = {
              ...(currentEntry ?? { kind: "configuration" as const }),
              ...preferences,
              enabled,
            };
            // The caller's publication left `axm.json` at the settings writer's
            // fixed point, so setting an entry equal to the one this install
            // reads live would be the writer's no-op. Decided from this
            // install's own live read of the entry.
            if (
              op.args.entryJustPublished === true &&
              currentEntry !== undefined &&
              Equal.equals(nextEntry, currentEntry)
            )
              return;
            yield* settingsWriter.setEntry("mcp-server", localName, nextEntry);
          })
        : lockEntry === undefined
          ? settingsWriter.setEntry("mcp-server", localName, {
              ...settingsEntry,
            })
          : desiredStateWriter.declare("mcp-server", {
              name: localName,
              resolutionKey: McpSourceKey.fromLockEntry(lockEntry),
              lockEntry,
              versionRange: op.args.declaration.versionRange,
              ...preferences,
              ...(nativeComponent === undefined ? {} : { nativeComponent }),
              enabled,
            });
    yield* writeEffect;
    const placement = yield* prepareWorkspaceRead(
      Effect.gen(function* () {
        const declaredEntries = yield* settings.entries("mcp-server");
        const entries = projectionNames.flatMap((name) => {
          const entry =
            name === localName ? (declaredEntries[name] ?? settingsEntry) : declaredEntries[name];
          return entry === undefined || entry.kind === "inline" ? [] : [{ name, entry }];
        });
        const first = entries[0];
        if (first === undefined) return undefined;
        const repository = yield* CodingAgentRepository;
        const unknownConfiguredAgentIds = yield* repository.getUnknownConfiguredAgentIds();
        if (strictAgentSync && unknownConfiguredAgentIds.length > 0) {
          return yield* new McpAgentSyncRefused({
            serverName: first.name,
            fault: "unknown-agents",
            agentIds: unknownConfiguredAgentIds,
          });
        }
        const configuredAgentIds = (yield* repository.getConfiguredAgents()).map(({ id }) => id);
        return { entries, unknownConfiguredAgentIds, configuredAgentIds };
      }),
      "documents",
    );
    const agentSyncSummaries =
      placement === undefined
        ? []
        : yield* Effect.forEach(
            placement.entries,
            ({ name, entry }) =>
              syncConfiguredAgentsOnInstall({
                wsBaseDir: location.baseDir,
                nativeDirectoryInputs: location.nativeDirectoryInputs,
                scope: location.scope,
                strict: strictAgentSync,
                serverName: name,
                canonicalPath,
                nothingRunnable,
                enabled: entry.enabled !== false,
                entry,
                manifest,
                unknownConfiguredAgentIds: placement.unknownConfiguredAgentIds,
                configuredAgentIds: placement.configuredAgentIds,
              }),
            { concurrency: 1 },
          );
    const agentSync: AgentSyncSummary = {
      status: agentSyncSummaries.some((summary) => summary.status === "degraded")
        ? "degraded"
        : "green",
      details: agentSyncSummaries.flatMap((summary) => summary.details),
      warnings: agentSyncSummaries.flatMap((summary) => summary.warnings),
      outcomes: agentSyncSummaries.flatMap((summary) => summary.outcomes),
    };

    const warnings = [
      ...(invocation?._tag === "resolved" ? invocation.warnings : []),
      ...agentSync.warnings,
    ];
    const change = classifyInstallChange({
      installedBefore,
      footprint: (yield* readFootprint)
        .slice(footprintBefore)
        .filter(isWorkspaceFootprint(path, location.baseDir)),
    });
    const agentOutputStatuses = agentSync.outcomes.map(({ agentId, outcome }) => ({
      agentId,
      ...(outcome.targets === undefined ? {} : { targets: outcome.targets }),
    }));

    return {
      result: "success",
      message: appendWarningsToMessage(
        `Installed ${localName} from ${settingsEntry.source} (canonical=success, agent-sync=${agentSync.status})`,
        warnings,
      ),
      artifact: mcpServerArtifact({
        lockEntry,
        previousVersion: Option.getOrUndefined(Option.map(acceptedEntry, lockEntryVersion)),
        scope: location.scope,
        change,
        agents: agentOutputStatuses.map(({ agentId }) => agentId),
        agentOutputStatuses: agentSyncSummaries.flatMap((summary) => summary.current),
        nativeLocations: agentOutputStatuses.flatMap(({ targets }) =>
          (targets ?? []).flatMap((target) =>
            target.nativeLocation === undefined ? [] : [target.nativeLocation],
          ),
        ),
        targets: [
          ...(lockEntry === undefined ? [] : [mcpSourceTarget(location.scope, lockEntry, change)]),
          mcpSettingsTarget(location.scope, change),
          ...agentConfigTargets(agentOutputStatuses),
        ],
      }),
    } satisfies JobStepResult;
  });
