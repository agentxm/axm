/**
 * Effective setup scope support derived from the extension-type and coding-agent catalogs.
 *
 * @experimental This API is unstable and may change without notice.
 */

import {
  CONFIGURABLE_AGENTS_BY_ID,
  type Agent,
  isCapabilitySupported,
  type NativeCapability,
} from "@agentxm/extension-model/unstable/agent-capabilities";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { userScopeRefusal } from "./scope-refusal.js";
import {
  EXTENSION_TYPE_TABLE,
  extensionTypeLabels,
  extensionTypes,
  type ExtensionType,
  type ExtensionPlacement,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";

type SetupScopeSupportStatus = "supported" | "project-only" | "unsupported" | "refused";

type SetupScopeSupportReasonCode =
  | "supported"
  | "no-configured-agents"
  | "unknown-agent"
  | "native-capability-unavailable"
  | "axm-capability-unavailable"
  | "project-only"
  | "scope-not-modeled";

export interface SetupScopeSupportOutcome {
  readonly target: "workspace" | "container" | "agent" | "agent-set";
  readonly agentId?: string;
  readonly agentName?: string;
  readonly status: SetupScopeSupportStatus;
  readonly reasonCode: SetupScopeSupportReasonCode;
  readonly reason: string;
}

export interface SetupScopeSupportCategory {
  readonly type: ExtensionType;
  readonly label: string;
  readonly placement: ExtensionPlacement;
  readonly outcomes: ReadonlyArray<SetupScopeSupportOutcome>;
}

const isConfigurableAgentId = (id: string): id is ConfigurableAgentId =>
  Object.hasOwn(CONFIGURABLE_AGENTS_BY_ID, id);

const nativeSupportsScope = (native: NativeCapability, scope: WorkspaceScope): boolean =>
  (native.availability.via === "native" || native.availability.via === "plugin") &&
  native.vendorStatus.state !== "removed" &&
  "scopes" in native &&
  native.scopes.includes(scope);

const capabilityReason = (axm: unknown, fallback: string): string =>
  typeof axm === "object" && axm !== null && "reason" in axm && typeof axm.reason === "string"
    ? axm.reason
    : fallback;

const supportedOutcome = (args: {
  readonly target: SetupScopeSupportOutcome["target"];
  readonly reason: string;
  readonly agentId?: string;
  readonly agentName?: string;
}): SetupScopeSupportOutcome => ({
  ...args,
  status: "supported",
  reasonCode: "supported",
});

const agentOutcome = (args: {
  readonly agentId: string;
  readonly agentName: string;
  readonly status: SetupScopeSupportStatus;
  readonly reasonCode: SetupScopeSupportReasonCode;
  readonly reason: string;
}): SetupScopeSupportOutcome => ({ target: "agent", ...args });

const noConfiguredAgentsOutcome = (): SetupScopeSupportOutcome => ({
  target: "agent-set",
  status: "unsupported",
  reasonCode: "no-configured-agents",
  reason: "No coding agents are configured for this scope.",
});

const unknownAgentOutcome = (agentId: string): SetupScopeSupportOutcome =>
  agentOutcome({
    agentId,
    agentName: agentId,
    status: "unsupported",
    reasonCode: "unknown-agent",
    reason: `${agentId} is not present in the coding-agent capability catalog.`,
  });

const capabilityUnavailableOutcome = (args: {
  readonly agentId: ConfigurableAgentId;
  readonly agentName: string;
  readonly typeLabel: string;
  readonly axmReason?: string;
}): SetupScopeSupportOutcome =>
  agentOutcome({
    agentId: args.agentId,
    agentName: args.agentName,
    status: "unsupported",
    reasonCode:
      args.axmReason === undefined ? "native-capability-unavailable" : "axm-capability-unavailable",
    reason:
      args.axmReason ??
      `${args.agentName} has no supported ${args.typeLabel.toLowerCase()} surface.`,
  });

const projectOnlyOutcome = (args: {
  readonly agentId: ConfigurableAgentId;
  readonly agentName: string;
  readonly typeLabel: string;
  readonly reason?: string;
}): SetupScopeSupportOutcome =>
  agentOutcome({
    agentId: args.agentId,
    agentName: args.agentName,
    status: "project-only",
    reasonCode: "project-only",
    reason:
      args.reason ??
      `${args.agentName} supports ${args.typeLabel.toLowerCase()} only for projects.`,
  });

const scopeNotModeledOutcome = (args: {
  readonly agentId: ConfigurableAgentId;
  readonly agentName: string;
  readonly typeLabel: string;
  readonly reason?: string;
}): SetupScopeSupportOutcome =>
  agentOutcome({
    agentId: args.agentId,
    agentName: args.agentName,
    status: "refused",
    reasonCode: "scope-not-modeled",
    reason:
      args.reason ??
      `AXM does not yet support ${args.typeLabel.toLowerCase()} for ${args.agentName} at the user level.`,
  });

const perAgentOutcomes = (
  agentIds: ReadonlyArray<string>,
  resolve: (agentId: ConfigurableAgentId) => SetupScopeSupportOutcome,
): ReadonlyArray<SetupScopeSupportOutcome> => {
  if (agentIds.length === 0) return [noConfiguredAgentsOutcome()];
  return agentIds.map((agentId) =>
    isConfigurableAgentId(agentId) ? resolve(agentId) : unknownAgentOutcome(agentId),
  );
};

const skillOutcome = (
  agentId: ConfigurableAgentId,
  scope: WorkspaceScope,
): SetupScopeSupportOutcome => {
  const agent: Agent = CONFIGURABLE_AGENTS_BY_ID[agentId];
  const capability = agent.capabilities.skill;
  const projectSupported =
    isCapabilitySupported(capability) && nativeSupportsScope(capability.native, "project");
  if (
    capability.native.availability.via === "none" ||
    capability.native.availability.via === "unknown"
  ) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "Skills",
    });
  }
  if (!isCapabilitySupported(capability)) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "Skills",
      axmReason: capabilityReason(capability.axm, `AXM does not support skills for ${agent.name}.`),
    });
  }
  if (nativeSupportsScope(capability.native, scope)) {
    const hasTarget =
      "locations" in capability.native &&
      capability.native.locations.some(
        (location) =>
          location.scope === scope &&
          location.role === "primary" &&
          location.shape === "directory" &&
          location.applicability.kind === "always",
      );
    if (!hasTarget)
      return scopeNotModeledOutcome({
        agentId,
        agentName: agent.name,
        typeLabel: "Skills",
        reason: `${agent.name} supports ${scope}-scope skills natively, but AXM has no verified ${scope}-scope skill directory.`,
      });
    return supportedOutcome({
      target: "agent",
      agentId,
      agentName: agent.name,
      reason: `${agent.name} supports skills in ${scope} scope.`,
    });
  }
  return projectSupported
    ? projectOnlyOutcome({ agentId, agentName: agent.name, typeLabel: "Skills" })
    : capabilityUnavailableOutcome({ agentId, agentName: agent.name, typeLabel: "Skills" });
};

const mcpOutcome = (
  agentId: ConfigurableAgentId,
  scope: WorkspaceScope,
): SetupScopeSupportOutcome => {
  const agent: Agent = CONFIGURABLE_AGENTS_BY_ID[agentId];
  const capability = agent.capabilities["mcp-server"];
  if (
    capability.native.availability.via === "none" ||
    capability.native.availability.via === "unknown"
  ) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "MCP servers",
    });
  }
  if (!isCapabilitySupported(capability) || capability.axm.writer === null) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "MCP servers",
      axmReason: capabilityReason(
        capability.axm,
        `AXM has no supported MCP writer for ${agent.name}.`,
      ),
    });
  }
  const locationIds = capability.axm.writer.config.locationIds;
  const targets =
    "locations" in capability.native
      ? capability.native.locations.filter((location) =>
          locationIds.some((id) => id === location.id),
        )
      : [];
  const hasTarget = targets.some((target) => target.scope === scope);
  if (nativeSupportsScope(capability.native, scope) && hasTarget) {
    return supportedOutcome({
      target: "agent",
      agentId,
      agentName: agent.name,
      reason: `${agent.name} has an AXM-managed ${scope}-scope MCP target.`,
    });
  }
  const hasProjectTarget = targets.some((target) => target.scope === "project");
  if (scope === "user" && nativeSupportsScope(capability.native, "user") && hasProjectTarget) {
    return scopeNotModeledOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "MCP servers",
      reason: `AXM manages only project-scope MCP configuration for ${agent.name}; the native user-scope surface is not modeled.`,
    });
  }
  return scope === "user" && hasProjectTarget
    ? projectOnlyOutcome({ agentId, agentName: agent.name, typeLabel: "MCP servers" })
    : capabilityUnavailableOutcome({
        agentId,
        agentName: agent.name,
        typeLabel: "MCP servers",
      });
};

// Only these targets have been checked against user installs for setup.
// The existing writer and native location checks still govern each capability.
const reviewedUserSetup = (id: ConfigurableAgentId) => id === "cursor" || id === "grok-cli";

const subagentOutcome = (
  agentId: ConfigurableAgentId,
  scope: WorkspaceScope,
): SetupScopeSupportOutcome => {
  const agent: Agent = CONFIGURABLE_AGENTS_BY_ID[agentId];
  const capability = agent.capabilities.subagent;
  const projectSupported =
    isCapabilitySupported(capability) && nativeSupportsScope(capability.native, "project");
  if (!projectSupported) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "Subagents",
      ...(capability.axm.status === "supported"
        ? {}
        : {
            axmReason: capabilityReason(
              capability.axm,
              `AXM does not support subagents for ${agent.name}.`,
            ),
          }),
    });
  }
  if (
    scope === "project" ||
    (reviewedUserSetup(agentId) &&
      "locations" in capability.native &&
      capability.native.locations.some(
        (location) =>
          location.scope === scope &&
          location.role === "primary" &&
          location.shape === "directory" &&
          location.applicability.kind === "always",
      ))
  ) {
    return supportedOutcome({
      target: "agent",
      agentId,
      agentName: agent.name,
      reason: `${agent.name} has an AXM-managed ${scope}-scope subagent target.`,
    });
  }
  const reason = userScopeRefusal({ agentId, agentName: agent.name, type: "subagents" });
  return nativeSupportsScope(capability.native, "user")
    ? scopeNotModeledOutcome({
        agentId,
        agentName: agent.name,
        typeLabel: "Subagents",
        reason,
      })
    : projectOnlyOutcome({
        agentId,
        agentName: agent.name,
        typeLabel: "Subagents",
        reason,
      });
};

const hookOutcome = (
  agentId: ConfigurableAgentId,
  scope: WorkspaceScope,
): SetupScopeSupportOutcome => {
  const agent: Agent = CONFIGURABLE_AGENTS_BY_ID[agentId];
  const capability = agent.capabilities.hook;
  if (
    capability.native.availability.via === "none" ||
    capability.native.availability.via === "unknown" ||
    !isCapabilitySupported(capability) ||
    capability.axm.writer === null
  ) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "Hooks",
      ...(capability.axm.status === "supported"
        ? {}
        : {
            axmReason: capabilityReason(
              capability.axm,
              `AXM does not support hooks for ${agent.name}.`,
            ),
          }),
    });
  }
  const locationIds = capability.axm.writer.locationIds;
  const hasTarget = (targetScope: WorkspaceScope) =>
    "locations" in capability.native &&
    capability.native.locations.some(
      (target) =>
        target.scope === targetScope &&
        target.applicability.kind === "always" &&
        locationIds.some((id) => id === target.id),
    );
  if (!hasTarget("project")) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "Hooks",
      axmReason: `AXM has no project-scope hook writer target for ${agent.name}.`,
    });
  }
  if (scope === "user" && (!reviewedUserSetup(agentId) || !hasTarget(scope))) {
    return projectOnlyOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "Hooks",
      reason: `AXM hook materialization for ${agent.name} is intentionally project-only.`,
    });
  }
  return supportedOutcome({
    target: "agent",
    agentId,
    agentName: agent.name,
    reason: `${agent.name} has an AXM-managed ${scope}-scope hook target.`,
  });
};

const instructionOutcome = (
  agentId: ConfigurableAgentId,
  scope: WorkspaceScope,
): SetupScopeSupportOutcome => {
  const agent: Agent = CONFIGURABLE_AGENTS_BY_ID[agentId];
  const capability = agent.instructions;
  if (
    capability.native.availability.via === "none" ||
    capability.native.availability.via === "unknown"
  ) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "instruction files",
    });
  }
  if (!isCapabilitySupported(capability)) {
    return capabilityUnavailableOutcome({
      agentId,
      agentName: agent.name,
      typeLabel: "instruction files",
      axmReason: capabilityReason(
        capability.axm,
        `AXM does not support instruction projection for ${agent.name}.`,
      ),
    });
  }
  if (nativeSupportsScope(capability.native, scope)) {
    const readers =
      "locations" in capability.native
        ? capability.native.locations.filter((location) => location.scope === scope)
        : [];
    // A primary path can require profile selection. Additional readers alone
    // never supply an instruction destination for setup.
    if (readers.length > 0 && readers.every((location) => location.role === "additional"))
      return scopeNotModeledOutcome({
        agentId,
        agentName: agent.name,
        typeLabel: "instruction files",
        reason: `AXM has no verified ${scope}-scope instruction destination for ${agent.name}.`,
      });
    return supportedOutcome({
      target: "agent",
      agentId,
      agentName: agent.name,
      reason: `${agent.name} supports instruction files in ${scope} scope.`,
    });
  }
  return scope === "user" && nativeSupportsScope(capability.native, "project")
    ? projectOnlyOutcome({
        agentId,
        agentName: agent.name,
        typeLabel: "instruction files",
      })
    : capabilityUnavailableOutcome({
        agentId,
        agentName: agent.name,
        typeLabel: "instruction files",
      });
};

export const setupScopeSupportOutcomes = (
  type: ExtensionType,
  agentIds: ReadonlyArray<string>,
  scope: WorkspaceScope,
): ReadonlyArray<SetupScopeSupportOutcome> => {
  switch (type) {
    case "skill":
      return perAgentOutcomes(agentIds, (agentId) => skillOutcome(agentId, scope));
    case "mcp-server":
      return perAgentOutcomes(agentIds, (agentId) => mcpOutcome(agentId, scope));
    case "subagent":
      return perAgentOutcomes(agentIds, (agentId) => subagentOutcome(agentId, scope));
    case "hook":
      return perAgentOutcomes(agentIds, (agentId) => hookOutcome(agentId, scope));
    case "rule":
      return [
        supportedOutcome({
          target: "workspace",
          reason: `Rule packages and the canonical instruction source are supported in ${scope} scope.`,
        }),
        ...perAgentOutcomes(agentIds, (agentId) => instructionOutcome(agentId, scope)),
      ];
    case "knowledge":
      return [
        supportedOutcome({
          target: "workspace",
          reason: `Knowledge bundles are supported in ${scope} scope.`,
        }),
      ];
    case "pack":
      return [
        supportedOutcome({
          target: "container",
          reason: `Pack intent is supported in ${scope} scope; member outcomes follow their categories.`,
        }),
      ];
  }
};

/** Derive setup's category and per-agent scope contract from canonical catalogs. */
export const setupScopeSupport = (
  agentIds: ReadonlyArray<string>,
  scope: WorkspaceScope,
): ReadonlyArray<SetupScopeSupportCategory> =>
  extensionTypes.map((type) => ({
    type,
    label: extensionTypeLabels[type],
    placement: EXTENSION_TYPE_TABLE[type].placement,
    outcomes: setupScopeSupportOutcomes(type, agentIds, scope),
  }));
