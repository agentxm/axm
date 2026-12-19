/**
 * Agent-agnostic extension type capability catalog.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { manifestSchemaUrlForType } from "../extensions/common.js";
import type { ExtensionTypeCatalog, ExtensionTypeDefinition } from "./schema.js";
import { STANDARDS } from "./standards.js";

const skill = {
  id: "skill",
  summary: "Package reusable agent skills with SKILL.md metadata and instructions.",
  description:
    "Reusable capability packages authored in the Agent Skills format. Read by the agent as task-specific behavior and grounded by the Agent Skills open standard.",
  standard: STANDARDS.skills,
  docs: [{ label: "Skill manifest schema", url: manifestSchemaUrlForType("skill") }],
} satisfies ExtensionTypeDefinition;

const mcpServer = {
  id: "mcp-server",
  summary: "Supply Model Context Protocol connection definitions for agents.",
  description:
    "An MCP extension supplies a connection definition that AXM writes to each configured agent's native settings. The Model Context Protocol is the authoritative standard for this capability.",
  standard: STANDARDS.mcp,
  docs: [{ label: "MCP extension manifest schema", url: manifestSchemaUrlForType("mcp-server") }],
} satisfies ExtensionTypeDefinition;

const subagent = {
  id: "subagent",
  summary: "Install specialized agent profiles into an agent's native subagent system.",
  description:
    "Delegated agent profiles installed into vendor-specific subagent layouts. Subagents have no governing open standard.",
  standard: null,
  docs: [{ label: "Subagent manifest schema", url: manifestSchemaUrlForType("subagent") }],
} satisfies ExtensionTypeDefinition;

const rule = {
  id: "rule",
  summary: "Distribute reusable rules that AXM injects into agent instruction files.",
  description:
    "A Rule extension supplies a reusable rule or instruction that AXM injects into agent instruction files such as AGENTS.md, and manages that injected content. Read by the agent to shape behavior. Instruction-file management itself is a workspace capability, not an extension type.",
  standard: STANDARDS.rules,
  docs: [{ label: "Rule manifest schema", url: manifestSchemaUrlForType("rule") }],
} satisfies ExtensionTypeDefinition;

const hook = {
  id: "hook",
  summary: "Install lifecycle hook extensions into an agent's native hook system.",
  description:
    "Lifecycle automation hooks installed into vendor-specific agent hook systems. Hooks have no governing open standard.",
  standard: null,
  docs: [{ label: "Hook manifest schema", url: manifestSchemaUrlForType("hook") }],
} satisfies ExtensionTypeDefinition;

const knowledge = {
  id: "knowledge",
  summary: "Package portable Open Knowledge Format concept bundles.",
  description:
    "Reference knowledge installed as isolated Markdown concept bundles using Open Knowledge Format 0.2. Knowledge is discoverable and readable without being injected into agent instructions.",
  standard: STANDARDS.okf,
  docs: [{ label: "Knowledge manifest schema", url: manifestSchemaUrlForType("knowledge") }],
} satisfies ExtensionTypeDefinition;

/** @experimental This API is unstable and may change without notice. */
export const EXTENSION_TYPES_BY_ID = {
  skill,
  "mcp-server": mcpServer,
  subagent,
  rule,
  hook,
  knowledge,
} satisfies ExtensionTypeCatalog;

/** @experimental This API is unstable and may change without notice. */
export const EXTENSION_TYPES = Object.values(EXTENSION_TYPES_BY_ID);
