import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import type { AgentOutputStatus } from "../operations/index.js";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { setupScopeSupportOutcomes } from "./setup-scope-support.js";

export type AgentOutputState = "projected" | "current";

type AgentOutputPolicy =
  | { readonly kind: "per-agent" }
  | { readonly kind: "workspace-capability" }
  | {
      readonly kind: "not-applicable";
      readonly reasonCode: AgentOutputStatus["reasonCode"];
      readonly reason: string;
    };

/**
 * Exhaustive policy for interpreting configured agents for every extension
 * type. A new type cannot compile until its configured-agent semantics exist.
 */
export const EXTENSION_AGENT_OUTPUT_POLICY = {
  skill: { kind: "per-agent" },
  "mcp-server": { kind: "per-agent" },
  subagent: { kind: "per-agent" },
  rule: { kind: "workspace-capability" },
  hook: { kind: "per-agent" },
  knowledge: { kind: "workspace-capability" },
  pack: {
    kind: "not-applicable",
    reasonCode: "container-owned",
    reason: "Each pack member reports its own agent output status.",
  },
} as const satisfies Readonly<Record<ExtensionType, AgentOutputPolicy>>;

const unsupportedOutcome = (args: {
  readonly type: ExtensionType;
  readonly name: string;
  readonly agentId: string;
  readonly reasonCode: AgentOutputStatus["reasonCode"];
  readonly reason: string;
}): AgentOutputStatus => ({
  extensionType: args.type,
  name: args.name,
  agentId: args.agentId,
  outcome: "unsupported",
  reasonCode: args.reasonCode,
  reason: args.reason,
});

/** Derive stable agent output statuses from canonical capability facts. */
export const deriveAgentOutputStatuses = (args: {
  readonly type: ExtensionType;
  readonly name: string;
  readonly agentIds: ReadonlyArray<string>;
  readonly scope: WorkspaceScope;
  readonly state: AgentOutputState;
  readonly targetState: "enabled" | "disabled" | "absent";
  readonly installed: boolean | null;
  readonly observedAgentIds?: ReadonlyArray<string>;
}): ReadonlyArray<AgentOutputStatus> => {
  const policy = EXTENSION_AGENT_OUTPUT_POLICY[args.type];
  const observed = new Set(args.observedAgentIds ?? []);

  if (policy.kind === "not-applicable") {
    return args.agentIds.map((agentId) => ({
      extensionType: args.type,
      name: args.name,
      agentId,
      outcome: "not-applicable",
      reasonCode: policy.reasonCode,
      reason: policy.reason,
    }));
  }

  const supportByAgent = new Map(
    // Knowledge discovery uses the same instruction surface as workspace Rules.
    setupScopeSupportOutcomes(
      args.type === "knowledge" ? "rule" : args.type,
      args.agentIds,
      args.scope,
    ).flatMap((outcome) =>
      outcome.agentId === undefined ? [] : [[outcome.agentId, outcome] as const],
    ),
  );

  return args.agentIds.map((agentId): AgentOutputStatus => {
    if (args.targetState !== "enabled") {
      return {
        extensionType: args.type,
        name: args.name,
        agentId,
        outcome: "not-applicable",
        reasonCode:
          args.type === "mcp-server" ? `mcp-${args.targetState}` : `extension-${args.targetState}`,
        reason:
          args.type === "mcp-server"
            ? `The MCP connection is ${args.targetState}.`
            : `The extension is ${args.targetState}, so no agent output is expected.`,
      };
    }

    const support = supportByAgent.get(agentId);
    if (support === undefined) {
      return unsupportedOutcome({
        type: args.type,
        name: args.name,
        agentId,
        reasonCode: "unknown-agent",
        reason: `${agentId} is not present in the coding-agent capability catalog.`,
      });
    }
    if (support.status !== "supported") {
      return unsupportedOutcome({
        type: args.type,
        name: args.name,
        agentId,
        reasonCode: support.reasonCode,
        reason: support.reason,
      });
    }

    const workspaceProjection = policy.kind === "workspace-capability";
    if (
      args.state === "current" &&
      (args.installed === null ||
        (args.installed && !workspaceProjection && args.observedAgentIds === undefined))
    ) {
      return {
        extensionType: args.type,
        name: args.name,
        agentId,
        outcome: "blocked",
        reasonCode: "native-observation-unavailable",
        reason: "AXM couldn't verify the installation or the expected agent output.",
      };
    }
    if (
      args.state === "current" &&
      (!args.installed || (!workspaceProjection && !observed.has(agentId)))
    ) {
      return {
        extensionType: args.type,
        name: args.name,
        agentId,
        outcome: "failed",
        reasonCode: args.installed ? "projection-missing" : "extension-missing",
        reason: args.installed
          ? `The expected output for ${agentId} is missing.`
          : "The configured extension is not installed.",
      };
    }

    return {
      extensionType: args.type,
      name: args.name,
      agentId,
      outcome: args.state,
      reasonCode: "supported",
      reason: support.reason,
    };
  });
};
