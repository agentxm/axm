/**
 * Pure derivation helpers for the agent capability catalog.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type {
  AgentDescriptor,
  AgentInstructionsDescriptor,
  AgentSubagentsDescriptor,
} from "../agents/types.js";
import { PER_AGENT_EXTENSION_TYPES, type PerAgentType } from "../extensions/common.js";
import { AGENTS } from "./catalog.js";
import { isConfigurableAgentId, type ConfigurableAgentId } from "./identity.js";
import { LEAF_EXTENSION_TYPES, type LeafExtensionType } from "../extension-types/schema.js";
import {
  SUPPORTED_AXM_SUPPORT,
  type Agent,
  type AgentExtensionCapability,
  type AxmSupport,
  type CanonicalHookEventId,
  type Detection,
  type HookBlockOutcome,
  type HookDecisionCapability,
  type HookMechanismFamily,
  type HookModifyOperation,
  type Scope,
  type StandardsCompliance,
  type NativeReadLocation,
  type DetectionMarker,
} from "./schema.js";

/** @experimental This API is unstable and may change without notice. */
export interface CapabilityListing {
  readonly type: LeafExtensionType;
  readonly capability: AgentExtensionCapability;
}

/** @experimental This API is unstable and may change without notice. */
export type NativeAgentCapabilities = {
  readonly [Type in PerAgentType]: Agent["capabilities"][Type]["native"];
};

/** @experimental This API is unstable and may change without notice. */
export type NativeAgent = Omit<Agent, "capabilities" | "instructions" | "permissions"> & {
  readonly capabilities: NativeAgentCapabilities;
  readonly instructions: Agent["instructions"]["native"];
  readonly permissions: Agent["permissions"]["native"];
};

/** @experimental This API is unstable and may change without notice. */
export type ExtensionCompatibilityInput =
  | { readonly type: LeafExtensionType }
  | { readonly type: "pack"; readonly memberTypes: ReadonlyArray<LeafExtensionType> };

/** @experimental This API is unstable and may change without notice. */
export type AgentCapabilityStatus =
  "native" | "native-deprecated" | "plugin" | "plugin-deprecated" | "none" | "unknown";

/** @experimental This API is unstable and may change without notice. */
export type AxmIntegrationStatus = AxmSupport | "writer";

/**
 * Classify native or plugin support and its lifecycle. Preserve unknown availability
 * separately from established absence.
 *
 * @example
 * ```ts
 * import { agentCapabilityStatus, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * agentCapabilityStatus(agent.capabilities.skill);
 * ```
 *
 * @experimental
 */
export const agentCapabilityStatus = (
  capability: AgentExtensionCapability,
): AgentCapabilityStatus => {
  switch (capability.native.availability.via) {
    case "unknown":
      return "unknown";
    case "none":
      return "none";
    case "native":
      return capability.native.vendorStatus.state === "active" ? "native" : "native-deprecated";
    case "plugin":
      return capability.native.vendorStatus.state === "active" ? "plugin" : "plugin-deprecated";
  }
};

/**
 * Report an available AXM writer, falling back to the recorded integration status when no
 * writer exists.
 *
 * @example
 * ```ts
 * import { axmIntegrationStatus, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * axmIntegrationStatus(agent.capabilities.skill);
 * ```
 *
 * @experimental
 */
export const axmIntegrationStatus = (capability: AgentExtensionCapability): AxmIntegrationStatus =>
  capability.axm.writer === null ? capability.axm.status : "writer";

/**
 * Check that both the vendor capability and the AXM integration support installation.
 * Unmodeled or removed surfaces return false.
 *
 * @example
 * ```ts
 * import { isCapabilitySupported, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * isCapabilitySupported(agent.capabilities.skill);
 * ```
 *
 * @experimental
 */
export const isCapabilitySupported = (capability: AgentExtensionCapability): boolean =>
  (capability.axm.writer !== null || capability.axm.status === SUPPORTED_AXM_SUPPORT) &&
  !("modeling" in capability.native && capability.native.modeling === "native-unmodeled") &&
  (capability.native.availability.via === "native" ||
    capability.native.availability.via === "plugin") &&
  capability.native.vendorStatus.state !== "removed";

const perAgentTypes = new Set<string>(PER_AGENT_EXTENSION_TYPES);

const isPerAgentType = (type: LeafExtensionType): type is PerAgentType => perAgentTypes.has(type);

/**
 * The capability record describing how one agent handles an extension type.
 * `rule` resolves to the agent's `instructions` slot: rules render into shared
 * workspace instruction files, but each agent still records how it consumes
 * them. Knowledge and Packs are outside the leaf type vocabulary.
 */
const capabilityForType = (
  agent: Agent,
  type: LeafExtensionType,
): AgentExtensionCapability | undefined => {
  if (type === "rule") return agent.instructions;
  if (isPerAgentType(type)) return agent.capabilities[type];
  return undefined;
};

const deriveAgentId = (agent: Agent): ConfigurableAgentId => {
  if (isConfigurableAgentId(agent.id)) return agent.id;
  throw new Error(`Cannot derive filesystem descriptor for non-configurable agent: ${agent.id}`);
};

const firstPathSegment = (path: string): string | undefined =>
  path.split("/").find((segment) => segment.length > 0);

const deriveRootDir = (agent: Agent): string | undefined =>
  agent.rootDir === null
    ? undefined
    : agent.rootDir ||
      ("locations" in agent.capabilities.skill.native
        ? firstPathSegment(
            agent.capabilities.skill.native.locations.find(
              (location) => location.scope === "project" && location.role === "primary",
            )?.path ?? "",
          )
        : undefined);

/**
 * Classify a project-relative skills directory using forward slashes. Paths outside
 * .agents/skills use the vendor convention.
 *
 * @example
 * ```ts
 * import { deriveSkillConvention } from "@agentxm/extension-model/unstable/agent-capabilities";
 * deriveSkillConvention(".agents/skills/review"); // "universal"
 * ```
 *
 * @experimental
 */
export const deriveSkillConvention = (directory: string): "universal" | "vendor" =>
  directory === ".agents/skills" || directory.startsWith(".agents/skills/")
    ? "universal"
    : "vendor";

const detectionMarkerKey = (marker: DetectionMarker): string =>
  marker.kind === "executable" ? `executable:${marker.name}` : `${marker.kind}:${marker.path}`;

const fileMarker = (path: string): DetectionMarker => ({
  kind: "file",
  path,
  signal: "supporting",
  note: null,
});

const appendMarker = (markers: Map<string, DetectionMarker>, marker: DetectionMarker): void => {
  markers.set(detectionMarkerKey(marker), marker);
};

const appendFileMarkers = (
  markersByScope: Record<Scope, Map<string, DetectionMarker>>,
  locations: ReadonlyArray<NativeReadLocation>,
): void => {
  for (const location of locations) {
    if (
      location.shape !== "file" ||
      location.applicability.kind !== "always" ||
      location.root === "xdg-config"
    )
      continue;
    appendMarker(
      markersByScope[location.scope],
      fileMarker(location.root === "home" ? `~/${location.path}` : location.path),
    );
  }
};

const deriveDetection = (agent: Agent, rootDir: string | undefined): Detection => {
  const projectMarkers = new Map<string, DetectionMarker>();
  const userMarkers = new Map<string, DetectionMarker>();
  const markersByScope = {
    project: projectMarkers,
    user: userMarkers,
  };

  if (rootDir !== undefined) {
    appendMarker(projectMarkers, {
      kind: "dir",
      path: rootDir,
      signal: "definitive",
      note: null,
    });
  }

  for (const [kind, capability] of Object.entries(agent.capabilities)) {
    if (kind !== "mcp-server" && kind !== "hook") continue;
    if (!("locations" in capability.native)) continue;
    const locations =
      kind === "mcp-server"
        ? capability.native.locations.filter(
            (location) => !("attribution" in location) || location.attribution !== "shared",
          )
        : capability.native.locations;
    appendFileMarkers(markersByScope, locations);
  }
  if ("locations" in agent.permissions.native)
    appendFileMarkers(markersByScope, agent.permissions.native.locations);

  for (const marker of agent.detection.project.markers) {
    appendMarker(projectMarkers, marker);
  }

  for (const marker of agent.detection.user.markers) {
    appendMarker(userMarkers, marker);
  }

  const project = Array.from(projectMarkers.values());
  const user = Array.from(userMarkers.values());
  return {
    project: { markers: project },
    user: { markers: user },
  };
};

const deriveSubagentsDescriptor = (agent: Agent): AgentSubagentsDescriptor | undefined => {
  const subagents = agent.capabilities.subagent;
  if (!("locations" in subagents.native)) return undefined;
  return {
    locations: subagents.native.locations,
    scopes: subagents.native.scopes,
    writerSupported: isCapabilitySupported(subagents),
  };
};

const deriveInstructionsDescriptor = (agent: Agent): AgentInstructionsDescriptor | undefined => {
  const instructions = agent.instructions;
  if (!("kind" in instructions.native)) return undefined;
  return {
    kind: instructions.native.kind,
    locations: instructions.native.locations,
    scopes: instructions.native.scopes,
    writerSupported: isCapabilitySupported(instructions),
    ...(instructions.native.importSyntax === null
      ? {}
      : { importSyntax: instructions.native.importSyntax }),
  };
};

/**
 * Derive a filesystem descriptor and detection markers. Throws if the agent ID is hosted or
 * unknown. Check isConfigurableAgentId before passing an arbitrary catalog entry.
 *
 * @example
 * ```ts
 * import { deriveAgentDescriptor, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * deriveAgentDescriptor(agent);
 * ```
 *
 * @experimental
 */
export const deriveAgentDescriptor = (agent: Agent): AgentDescriptor => {
  const subagents = deriveSubagentsDescriptor(agent);
  const instructions = deriveInstructionsDescriptor(agent);
  const rootDir = deriveRootDir(agent);
  const detection = deriveDetection(agent, rootDir);
  const skills =
    "locations" in agent.capabilities.skill.native
      ? {
          locations: agent.capabilities.skill.native.locations,
          scopes: agent.capabilities.skill.native.scopes,
          writerSupported: isCapabilitySupported(agent.capabilities.skill),
        }
      : undefined;

  return {
    id: deriveAgentId(agent),
    name: agent.name,
    rootDir,
    detection,
    ...(skills === undefined ? {} : { skills }),
    ...(subagents === undefined ? {} : { subagents }),
    ...(instructions === undefined ? {} : { instructions }),
  };
};

/**
 * List leaf capabilities with recorded support, availability or evidence. An agent with no
 * such entries yields an empty list.
 *
 * @example
 * ```ts
 * import { listCapabilities, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * listCapabilities(agent);
 * ```
 *
 * @experimental
 */
export const listCapabilities = (agent: Agent): ReadonlyArray<CapabilityListing> => {
  const capabilities: Array<CapabilityListing> = [];

  for (const type of LEAF_EXTENSION_TYPES) {
    const capability = capabilityForType(agent, type);
    if (capability === undefined) continue;
    if (
      capability.axm.status !== "unsupported" ||
      capability.axm.writer !== null ||
      capability.native.availability.via !== "none" ||
      capability.native.sources.length > 0 ||
      capability.native.docs.length > 0 ||
      capability.native.notes !== null
    ) {
      capabilities.push({ type, capability });
    }
  }

  return capabilities;
};

/**
 * Check AXM installation support for a type that has a per-agent capability slot.
 *
 * @example
 * ```ts
 * import { agentSupportsType, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * agentSupportsType(agent, "skill");
 * ```
 *
 * @experimental
 */
export const agentSupportsType = (agent: Agent, type: PerAgentType): boolean => {
  const capability = agent.capabilities[type];
  return isCapabilitySupported(capability);
};

/**
 * List installable leaf types for this agent, including rules when its instruction surface
 * supports them. Returns an empty array when none qualify.
 *
 * @example
 * ```ts
 * import { getSupportedExtensionTypesForAgent, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * getSupportedExtensionTypesForAgent(agent);
 * ```
 *
 * @experimental
 */
export const getSupportedExtensionTypesForAgent = (
  agent: Agent,
): ReadonlyArray<LeafExtensionType> =>
  LEAF_EXTENSION_TYPES.filter((type) => agentSatisfiesType(agent, type));

// A type the catalog models no capability for is treated as unsupported.
const agentSatisfiesType = (agent: Agent, type: LeafExtensionType): boolean => {
  const capability = capabilityForType(agent, type);
  return capability !== undefined && isCapabilitySupported(capability);
};

/**
 * Filter the catalog to agents supporting every requested leaf type. An empty request or no
 * matches yields an empty list.
 *
 * @example
 * ```ts
 * import { getSupportedAgentsForExtensionTypes } from "@agentxm/extension-model/unstable/agent-capabilities";
 * getSupportedAgentsForExtensionTypes(["skill", "rule"]);
 * ```
 *
 * @experimental
 */
export const getSupportedAgentsForExtensionTypes = (
  types: ReadonlyArray<LeafExtensionType>,
  catalog: ReadonlyArray<Agent> = AGENTS,
): ReadonlyArray<Agent> => {
  if (types.length === 0) return [];
  return catalog.filter((agent) => types.every((type) => agentSatisfiesType(agent, type)));
};

/**
 * List agents supporting one leaf type in catalog order. Returns an empty list for an
 * unsupported type.
 *
 * @example
 * ```ts
 * import { getSupportedAgentsForExtensionType } from "@agentxm/extension-model/unstable/agent-capabilities";
 * getSupportedAgentsForExtensionType("skill");
 * ```
 *
 * @experimental
 */
export const getSupportedAgentsForExtensionType = (
  type: LeafExtensionType,
  catalog: ReadonlyArray<Agent> = AGENTS,
): ReadonlyArray<Agent> => getSupportedAgentsForExtensionTypes([type], catalog);

/**
 * Find agents supporting the extension or every listed Pack member type. Empty Packs have no
 * matches.
 *
 * @example
 * ```ts
 * import { getSupportedAgentsForExtension } from "@agentxm/extension-model/unstable/agent-capabilities";
 * getSupportedAgentsForExtension({ type: "pack", memberTypes: ["skill", "rule"] });
 * ```
 *
 * @experimental
 */
export const getSupportedAgentsForExtension = (
  extension: ExtensionCompatibilityInput,
  catalog: ReadonlyArray<Agent> = AGENTS,
): ReadonlyArray<Agent> =>
  extension.type === "pack"
    ? getSupportedAgentsForExtensionTypes(extension.memberTypes, catalog)
    : getSupportedAgentsForExtensionType(extension.type, catalog);

/** @experimental This API is unstable and may change without notice. */
export type HookDecisionKind = HookDecisionCapability["kind"];

/** Exact native outcomes required by one implementation binding. */
export interface HookDecisionRequirement {
  readonly outcomes?: ReadonlyArray<HookBlockOutcome> | undefined;
  readonly operations?: ReadonlyArray<HookModifyOperation> | undefined;
}

/** Structural contract accepts native bindings without depending on the manifest module. */
export interface HookInstallBinding {
  readonly event: string;
  readonly matcher?: string | undefined;
  readonly handler: {
    readonly type: string;
    readonly name?: string | undefined;
    readonly timeoutMs?: number | undefined;
  };
  readonly requires?: HookDecisionRequirement | undefined;
}

/** @experimental This API is unstable and may change without notice. */
export interface HookInstallabilityVerdict {
  readonly installable: boolean;
  readonly reason: string;
}

/** @experimental This API is unstable and may change without notice. */
export interface HookPortabilityRequirement {
  readonly events: ReadonlyArray<CanonicalHookEventId>;
  readonly mechanisms: ReadonlyArray<HookMechanismFamily>;
  readonly decisions: ReadonlyArray<HookDecisionKind>;
}

/** @experimental This API is unstable and may change without notice. */
export interface HookPortabilityVerdict {
  readonly standardsCompliance: StandardsCompliance;
  readonly reason: string;
}

const hookDecisionKinds = (
  decisions: ReadonlyArray<HookDecisionCapability>,
): ReadonlySet<HookDecisionKind> => new Set(decisions.map((decision) => decision.kind));

const missingValues = <T extends string>(
  required: ReadonlyArray<T>,
  available: ReadonlySet<T>,
): ReadonlyArray<T> => required.filter((value) => !available.has(value));

const unique = <T extends string>(values: ReadonlyArray<T>): ReadonlyArray<T> =>
  Array.from(new Set(values));

/**
 * Summarize the canonical events, tools and decisions of a native hook system. An unmodeled
 * system yields empty lists.
 *
 * @example
 * ```ts
 * import { canonicalHookCoverage, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * canonicalHookCoverage(agent);
 * ```
 *
 * @experimental
 */
export const canonicalHookCoverage = (agent: Agent) => {
  const hook = agent.capabilities.hook;
  if (!("events" in hook.native)) {
    return {
      events: [],
      tools: [],
      mechanism: [],
      matcherKinds: [],
      decision: [],
    };
  }

  return {
    events: unique(hook.native.events.map((event) => event.canonical)),
    tools: unique(hook.native.tools.map((tool) => tool.canonical)),
    mechanism: unique(hook.native.mechanism),
    matcherKinds: unique(hook.native.events.map((event) => event.matcher.kind)),
    decision: hook.native.events.flatMap((event) => event.decision),
  };
};

/**
 * Check a native Hook binding against the agent and its writer. An unsupported binding
 * returns a negative verdict with the reason.
 *
 * @example
 * ```ts
 * import { evaluateHookInstallability, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * evaluateHookInstallability(agent, { event: "Stop", handler: { type: "command" } });
 * ```
 */
export const evaluateHookInstallability = (
  agent: Agent,
  binding: HookInstallBinding,
): HookInstallabilityVerdict => {
  const hook = agent.capabilities.hook;
  if (hook.native.availability.via === "unknown")
    return {
      installable: false,
      reason: `${agent.name}'s hook availability has not been established.`,
    };
  if (hook.native.availability.via === "none" || hook.native.vendorStatus.state === "removed")
    return { installable: false, reason: `${agent.name} has no available native hook system.` };
  if (!("events" in hook.native) || hook.axm.writer === null || hook.native.entryDialect === null)
    return {
      installable: false,
      reason: `AXM has no verified native hook writer for ${agent.name}.`,
    };
  if (binding.handler.type !== "command" || !hook.native.mechanism.includes("command-stdin"))
    return {
      installable: false,
      reason: `${agent.name} cannot project the ${binding.handler.type} handler.`,
    };
  if (
    binding.handler.name !== undefined &&
    hook.native.entryDialect.commandNameSerialization !== "manifest"
  )
    return {
      installable: false,
      reason: `${agent.name}'s writer cannot preserve an explicit command name.`,
    };
  if (
    binding.handler.timeoutMs !== undefined &&
    hook.native.entryDialect.timeoutSerialization === "seconds" &&
    binding.handler.timeoutMs % 1000 !== 0
  )
    return {
      installable: false,
      reason: `${agent.name}'s writer accepts whole-second timeouts; the declared milliseconds cannot be represented exactly.`,
    };
  const matches = hook.native.events.filter((event) => event.nativeName === binding.event);
  const event = matches[0];
  if (matches.length !== 1 || event === undefined)
    return {
      installable: false,
      reason: `${agent.name} has no unambiguous native ${binding.event} event.`,
    };
  if (binding.matcher !== undefined && event.matcher.kind === "none-imperative")
    return {
      installable: false,
      reason: `${agent.name} cannot express a matcher for ${binding.event}.`,
    };
  const outcomes = new Set(
    event.decision.flatMap((decision) => (decision.kind === "block" ? decision.outcomes : [])),
  );
  const operations = new Set(
    event.decision.flatMap((decision) => (decision.kind === "modify" ? decision.operations : [])),
  );
  const missingOutcomes = missingValues(binding.requires?.outcomes ?? [], outcomes);
  const missingOperations = missingValues(binding.requires?.operations ?? [], operations);
  if (missingOutcomes.length > 0 || missingOperations.length > 0)
    return {
      installable: false,
      reason: `${agent.name} ${binding.event} cannot preserve required semantics: ${[...missingOutcomes, ...missingOperations].join(", ")}.`,
    };
  return {
    installable: true,
    reason: `${agent.name} can project native ${binding.event}; runtime execution remains unverified.`,
  };
};

/**
 * Grade Hook interoperability against the requested events, mechanisms and decisions. Missing
 * support produces a partial or absent compliance grade with the reason.
 *
 * @example
 * ```ts
 * import { deriveHookPortability, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * deriveHookPortability(agent, { events: [], mechanisms: ["command-stdin"], decisions: [] });
 * ```
 *
 * @experimental
 */
export const deriveHookPortability = (
  agent: Agent,
  requirement: HookPortabilityRequirement,
): HookPortabilityVerdict => {
  const hook = agent.capabilities.hook;
  if (hook.native.availability.via === "none") {
    return {
      standardsCompliance: "none",
      reason: `${agent.name} has no known native hook surface.`,
    };
  }
  if (!("events" in hook.native)) {
    return {
      standardsCompliance: "none",
      reason: `${agent.name} has no modeled native hook events.`,
    };
  }

  const coverage = canonicalHookCoverage(agent);
  const eventIds = new Set<CanonicalHookEventId>(coverage.events);
  const missingEvents = missingValues(requirement.events, eventIds);
  if (missingEvents.length > 0) {
    return {
      standardsCompliance: "none",
      reason: `${agent.name} does not expose required hook event(s): ${missingEvents.join(", ")}.`,
    };
  }

  const mechanisms = new Set<HookMechanismFamily>(coverage.mechanism);
  const missingMechanisms = missingValues(requirement.mechanisms, mechanisms);
  const availableDecisionKinds = hookDecisionKinds(coverage.decision);
  const missingDecisions = missingValues(requirement.decisions, availableDecisionKinds);
  const partialReasons = [
    ...(requirement.mechanisms.some((mechanism) => mechanism !== "command-stdin")
      ? ["AXM implements command-stdin hook invocation only"]
      : []),
    ...(missingMechanisms.length === 0
      ? []
      : [`missing mechanism(s): ${missingMechanisms.join(", ")}`]),
    ...(missingDecisions.length === 0
      ? []
      : [`missing decision(s): ${missingDecisions.join(", ")}`]),
    ...(hook.axm.writer !== null ? [] : ["AXM has no writer"]),
  ];

  if (partialReasons.length > 0) {
    return {
      standardsCompliance: "partial",
      reason: `${agent.name} has a native hook surface, but ${partialReasons.join("; ")}.`,
    };
  }

  return {
    standardsCompliance: "full",
    reason: `${agent.name} supports the required hook events, mechanism, decisions, and AXM writer.`,
  };
};

/**
 * Project vendor capabilities without AXM writer or integration fields. Unknown native
 * availability is preserved.
 *
 * @example
 * ```ts
 * import { toNativeAgent, agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
 * const agent = agentById("codex");
 * toNativeAgent(agent);
 * ```
 *
 * @experimental
 */
export const toNativeAgent = (agent: Agent): NativeAgent => ({
  id: agent.id,
  name: agent.name,
  vendor: agent.vendor,
  homepage: agent.homepage,
  interfaces: agent.interfaces,
  family: agent.family,
  rootDir: agent.rootDir,
  ...(agent.installTarget === undefined ? {} : { installTarget: agent.installTarget }),
  lifecycle: agent.lifecycle,
  ...(agent.profile === undefined ? {} : { profile: agent.profile }),
  detection: agent.detection,
  docs: agent.docs,
  capabilities: {
    skill: agent.capabilities.skill.native,
    "mcp-server": agent.capabilities["mcp-server"].native,
    subagent: agent.capabilities.subagent.native,
    hook: agent.capabilities.hook.native,
  },
  instructions: agent.instructions.native,
  permissions: agent.permissions.native,
});
