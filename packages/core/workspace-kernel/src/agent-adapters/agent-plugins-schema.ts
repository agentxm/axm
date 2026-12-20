/**
 * The Agent Plugins schema release AXM reads. Every document of a plugin package
 * names its schema under this one release, so supporting another release is one edit.
 */
export const AGENT_PLUGINS_SCHEMA_BASE = "https://agent-plugins.org/schemas/";
const release = `${AGENT_PLUGINS_SCHEMA_BASE}1.0.0/` as const;

/** The `$schema` of the `plugin.json` manifest. */
export const AGENT_PLUGINS_MANIFEST_SCHEMA = `${release}plugin.schema.json` as const;
/** The `$schema` of the `mcp.json` container. */
export const AGENT_PLUGINS_MCP_SCHEMA = `${release}mcp.schema.json` as const;
