import type {
  AgentMcpServerInspection,
  DesiredMcpServerInspection,
} from "@agentxm/workspace-kernel/projection";
import * as Schema from "effect/Schema";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import { ConfiguredAgentOutcomeSchema } from "@agentxm/workspace-kernel/operations";

/** Show details extend the same per-agent outcome reported by plans and lists. */
export const ShowAgentOutcomeSchema = Schema.Struct({
  ...ConfiguredAgentOutcomeSchema.fields,
  fields: Schema.optionalKey(Schema.Array(Schema.String)),
  warnings: Schema.optionalKey(Schema.Array(Schema.String)),
  configuration: Schema.optionalKey(Schema.Literals(["valid", "blocked", "unverified"])),
  projection: Schema.optionalKey(Schema.String),
  readiness: Schema.optionalKey(Schema.Literals(["blocked", "unverified"])),
  runtime: Schema.optionalKey(Schema.Literal("not-checked")),
});

export type ShowAgentOutcome = typeof ShowAgentOutcomeSchema.Type;

const mcpNextSteps = (
  status: AgentMcpServerInspection["status"],
  enabled: boolean,
  sync: string,
): ReadonlyArray<string> => {
  switch (status) {
    case "match":
      return enabled ? ["Verify the connection in the host's MCP settings."] : [];
    case "drift":
    case "absent":
      return [`Review the native changes with ${sync}.`];
    case "unsupported":
      return ["Check the host's supported transports and input formats."];
    case "blocked":
    case "unverified":
      return ["Resolve the reported configuration or host support issue before syncing."];
  }
};

export const showMcpAgentOutcomes = (
  inspected: DesiredMcpServerInspection,
  enabled: boolean,
  sync: string,
): ReadonlyArray<ShowAgentOutcome> =>
  inspected.outcomes.map((outcome, index) => {
    const inspection = inspected.inspections[index];
    const status = inspection?.status ?? "unverified";
    return {
      ...outcome,
      fields: inspection?.fields ?? [],
      warnings: inspection?.warnings ?? [],
      configuration:
        status === "blocked" || status === "unsupported"
          ? "blocked"
          : status === "unverified"
            ? "unverified"
            : "valid",
      projection: status,
      readiness: status === "match" ? "unverified" : "blocked",
      runtime: "not-checked",
      manualActions: outcome.manualActions ?? mcpNextSteps(status, enabled, sync),
    };
  });

export const filterShowAgentOutcomes = (args: {
  readonly outcomes: ReadonlyArray<ShowAgentOutcome>;
  readonly requested: ReadonlyArray<string>;
  readonly configured: ReadonlyArray<string>;
  readonly type: ExtensionType;
  readonly name: string;
}): ReadonlyArray<ShowAgentOutcome> => {
  if (args.requested.length === 0) return args.outcomes;
  return [
    ...args.outcomes.filter((outcome) => args.requested.includes(outcome.agentId)),
    ...[...new Set(args.requested)]
      .filter(
        (agentId) =>
          !args.configured.includes(agentId) &&
          !args.outcomes.some((outcome) => outcome.agentId === agentId),
      )
      .map((agentId): ShowAgentOutcome => ({
        extensionType: args.type,
        name: args.name,
        agentId,
        outcome: "not-applicable",
        reasonCode: "agent-not-configured",
        reason: "This agent is not configured in the selected scope.",
        configuration: "unverified",
        projection: "not-configured",
        readiness: "blocked",
        runtime: "not-checked",
        manualActions: ["Configure the agent in this scope before projecting the extension."],
      })),
  ];
};
