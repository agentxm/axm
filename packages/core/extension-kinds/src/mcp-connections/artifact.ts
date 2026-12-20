import {
  acquiredExtensionDisplayPathFromLockEntry,
  acquiredRootDisplayPath,
  lockfileDisplayPath,
  lockEntryVersion,
  settingsDisplayPath,
  type McpServerLockEntry,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  mergeArtifactChange,
  type JobStepArtifact,
  type JobStepArtifactTarget,
} from "@agentxm/workspace-kernel/operations";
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

/** One target per shared native config, listing all participating agents. */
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
      existing.change = mergeArtifactChange(existing.change, target.change);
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
  /** The accepted version an install replaced, stated only when it moved. */
  readonly previousVersion?: string | undefined;
  readonly scope: JobStepArtifact["scope"];
  readonly change: JobStepArtifact["change"];
  readonly targets: ReadonlyArray<JobStepArtifactTarget>;
  readonly agents?: ReadonlyArray<string>;
  readonly agentOutputStatuses?: JobStepArtifact["agentOutputStatuses"];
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
    ...(args.agentOutputStatuses?.length ? { agentOutputStatuses: args.agentOutputStatuses } : {}),
    ...(args.agents === undefined ? {} : { agents: args.agents }),
    ...(version === undefined ? {} : { version }),
    ...(args.previousVersion === undefined || args.previousVersion === version
      ? {}
      : { previousVersion: args.previousVersion }),
    ...(args.targets.length === 0
      ? {}
      : {
          fileCount: args.targets.length,
          targets: args.targets,
        }),
  };
};
