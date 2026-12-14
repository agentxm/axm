import {
  acquiredExtensionDisplayPathFromLockEntry,
  acquiredRootDisplayPath,
  lockfileDisplayPath,
  lockEntryVersion,
  settingsDisplayPath,
  type McpServerLockEntry,
} from "@agentxm/workspace-kernel/workspace-state";
import type { JobStepArtifact, JobStepArtifactTarget } from "@agentxm/workspace-kernel/operations";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  combineNativeLocationOutcomes,
  type NativeLocationOutcome,
} from "@agentxm/workspace-kernel/locations";

const mcpConfigSurface = (scope: WorkspaceScope): string =>
  `${settingsDisplayPath(scope)} / ${lockfileDisplayPath(scope)}`;

const mcpServerSourcePath = (scope: WorkspaceScope, entry: McpServerLockEntry): string =>
  acquiredExtensionDisplayPathFromLockEntry(
    acquiredRootDisplayPath(scope),
    entry,
    "mcps",
    entry.identity.name,
  );

export interface AgentMcpConfigOutcome {
  readonly agentId: string;
  readonly targets?: ReadonlyArray<JobStepArtifactTarget>;
}

const mergeTargetChange = (
  current: JobStepArtifactTarget["change"],
  next: JobStepArtifactTarget["change"],
): JobStepArtifactTarget["change"] => {
  if (current === "created" || next === "created") return "created";
  if (current === "updated" || next === "updated") return "updated";
  if (current === "removed" || next === "removed") return "removed";
  return "unchanged";
};

export const agentConfigTargets = (
  outcomes: ReadonlyArray<AgentMcpConfigOutcome>,
): ReadonlyArray<JobStepArtifactTarget> => {
  const grouped = new Map<
    string,
    {
      readonly path: string;
      change: JobStepArtifactTarget["change"];
      agentIds: Array<string>;
    }
  >();

  for (const outcome of outcomes) {
    for (const target of outcome.targets ?? []) {
      const existing = grouped.get(target.path);
      if (existing === undefined) {
        grouped.set(target.path, {
          path: target.path,
          change: target.change,
          agentIds: [outcome.agentId],
        });
        continue;
      }
      existing.change = mergeTargetChange(existing.change, target.change);
      existing.agentIds.push(outcome.agentId);
    }
  }

  return Array.from(grouped.values()).map((target) => ({
    path: target.path,
    change: target.change,
    agentIds: target.agentIds,
  }));
};

export const mcpSettingsTarget = (
  scope: WorkspaceScope,
  change: JobStepArtifactTarget["change"],
): JobStepArtifactTarget => ({
  path: settingsDisplayPath(scope),
  change,
});

export const mcpSourceTarget = (
  scope: WorkspaceScope,
  entry: McpServerLockEntry,
  change: JobStepArtifactTarget["change"],
): JobStepArtifactTarget => ({
  path: mcpServerSourcePath(scope, entry),
  change,
});

export const mcpServerArtifact = (args: {
  readonly lockEntry: McpServerLockEntry | undefined;
  readonly scope: JobStepArtifact["scope"];
  readonly change: JobStepArtifact["change"];
  readonly targets: ReadonlyArray<JobStepArtifactTarget>;
  readonly agents?: ReadonlyArray<string>;
  readonly agentOutcomes?: JobStepArtifact["agentOutcomes"];
  readonly nativeLocations?: ReadonlyArray<NativeLocationOutcome>;
}): JobStepArtifact => {
  const version = args.lockEntry === undefined ? undefined : lockEntryVersion(args.lockEntry);

  return {
    path:
      args.lockEntry === undefined
        ? mcpConfigSurface(args.scope)
        : mcpServerSourcePath(args.scope, args.lockEntry),
    scope: args.scope,
    change: args.change,
    nativeLocations: combineNativeLocationOutcomes(args.nativeLocations ?? []),
    ...(args.agentOutcomes?.length ? { agentOutcomes: args.agentOutcomes } : {}),
    ...(args.agents === undefined ? {} : { agents: args.agents }),
    ...(version === undefined ? {} : { version }),
    ...(args.targets.length === 0
      ? {}
      : {
          fileCount: args.targets.length,
          targets: args.targets,
        }),
  };
};
