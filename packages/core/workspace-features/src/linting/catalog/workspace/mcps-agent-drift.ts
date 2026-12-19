import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { planMcpServerTargets } from "@agentxm/workspace-kernel/agent-adapters";
import { diffAgentEntry } from "@agentxm/workspace-kernel/projection";
import type {
  McpServerEntry,
  ObservedMcpServer,
  WorkspaceMcpServerRecord,
} from "@agentxm/workspace-kernel/workspace-state";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import type { AdvisoryFinding, AdvisoryRule, LintFinding } from "@agentxm/extension-content/lint";

const RULE_ID = "workspace/mcps-agent-drift";

const relativeToRoot = (root: string, file: string): string => {
  if (file === root) return "";
  const prefix = root.endsWith("/") ? root : `${root}/`;
  return file.startsWith(prefix) ? file.slice(prefix.length) : file;
};

const isInlineEntry = (entry: McpServerEntry): boolean => entry.kind === "inline";

const configuredEntry = (row: WorkspaceMcpServerRecord): McpServerEntry | undefined =>
  row.membershipOrigin._tag === "direct" ? row.membershipOrigin.declared.entry : undefined;

const managedConfigObservations = (
  observations: ReadonlyArray<ObservedMcpServer>,
): ReadonlyArray<ObservedMcpServer> =>
  observations.filter(
    (observed) =>
      (observed.origin._tag === "agent-mcp-config" ||
        observed.origin._tag === "workspace-mcp-config") &&
      observed.config !== null,
  );

const configuredAgentIds = (context: WorkspaceRuleContext): Effect.Effect<ReadonlySet<string>> =>
  Effect.gen(function* () {
    const settings = yield* Effect.result(context.workspace.state.settings);
    if (Result.isFailure(settings) || Option.isNone(settings.success)) {
      return new Set<string>();
    }
    return new Set(settings.success.value.agents ?? []);
  });

const findingFor = (args: {
  readonly name: string;
  readonly observed: ObservedMcpServer;
  readonly fields: ReadonlyArray<string>;
  readonly consumers: ReadonlyArray<string>;
  readonly root: string;
}): AdvisoryFinding => {
  const finding = {
    kind: "advisory",
    ruleId: RULE_ID,
    severity: "warning",
    message:
      `MCP connection '${args.name}' has drifted ${args.observed.origin._tag === "agent-mcp-config" ? `agent config for ${args.observed.origin.agentId}` : `shared config for ${args.consumers.join(", ")}`} ` +
      `(${args.fields.join(", ")}).`,
  } satisfies Omit<AdvisoryFinding, "location">;
  return args.observed.configFile === null
    ? finding
    : { ...finding, location: { file: relativeToRoot(args.root, args.observed.configFile) } };
};

interface DriftedAgentConfig {
  readonly row: WorkspaceMcpServerRecord;
  readonly observed: ObservedMcpServer;
  readonly fields: ReadonlyArray<string>;
  readonly consumers: ReadonlyArray<string>;
}

const configFileMatchesTarget = (configFile: string, targetPath: string): boolean =>
  configFile === targetPath ||
  configFile.endsWith(`/${targetPath}`) ||
  (targetPath.startsWith("~/") && configFile.endsWith(`/${targetPath.slice(2)}`));

/**
 * The entry the target plan renders for the file this observed entry lives in,
 * compared by decoded value: the same plan the writer and the inspector use.
 */
const checkObservation = (args: {
  readonly row: WorkspaceMcpServerRecord;
  readonly entry: McpServerEntry;
  readonly observed: ObservedMcpServer;
  readonly configuredAgents: ReadonlySet<string>;
}): DriftedAgentConfig | undefined => {
  if (args.observed.config === null || args.observed.configFile === null) return undefined;
  const configFile = args.observed.configFile;
  const plan = planMcpServerTargets({
    agentIds: [...args.configuredAgents],
    scope: args.row.key.scope,
    serverName: args.row.key.name,
    declaration: args.entry,
    enabled: args.entry.enabled ?? true,
  });
  if (plan._tag === "invalid") return undefined;
  const agentId =
    args.observed.origin._tag === "agent-mcp-config" ? args.observed.origin.agentId : undefined;
  const write = plan.writes.find(
    (candidate) =>
      configFileMatchesTarget(configFile, candidate.target.path) &&
      (agentId !== undefined
        ? candidate.agentIds.includes(agentId)
        : candidate.target.attribution === "shared"),
  );
  if (write === undefined) return undefined;
  const drift = diffAgentEntry(
    { _tag: "projected", entry: write.entry, warnings: [] },
    args.observed.config,
  );
  return drift._tag === "drift"
    ? { row: args.row, observed: args.observed, fields: drift.fields, consumers: write.agentIds }
    : undefined;
};

const driftedAgentConfigs = (
  rows: ReadonlyArray<WorkspaceMcpServerRecord>,
  configuredAgents: ReadonlySet<string>,
): ReadonlyArray<DriftedAgentConfig> =>
  rows.flatMap((row) => {
    const entry = configuredEntry(row);
    if (entry === undefined || !isInlineEntry(entry)) return [];
    return managedConfigObservations(row.observed).flatMap((observed) => {
      if (
        observed.origin._tag === "agent-mcp-config" &&
        !configuredAgents.has(observed.origin.agentId)
      ) {
        return [];
      }
      const drift = checkObservation({ row, entry, observed, configuredAgents });
      return drift === undefined ? [] : [drift];
    });
  });

const findingsForRows = (
  rows: ReadonlyArray<WorkspaceMcpServerRecord>,
  configuredAgents: ReadonlySet<string>,
  root: string,
): ReadonlyArray<LintFinding> =>
  driftedAgentConfigs(rows, configuredAgents).map((drift) =>
    findingFor({
      name: drift.row.key.name,
      observed: drift.observed,
      fields: drift.fields,
      consumers: drift.consumers,
      root,
    }),
  );

export const mcpServerAgentDriftRule: AdvisoryRule<WorkspaceRuleContext> = {
  id: RULE_ID,
  description: "Managed MCP connection agent configs match AXM settings.",
  kind: "advisory",
  severity: "warning",
  check: (context) =>
    Effect.gen(function* () {
      // Only inline declarations have a configuration to compare. They
      // require no source binding or Pack expansion.
      const rows = yield* Effect.result(context.workspace.mcpServers.connections(undefined));
      if (Result.isFailure(rows)) return [];
      const agents = yield* configuredAgentIds(context);
      return findingsForRows(rows.success.records, agents, context.subject.root);
    }),
};
