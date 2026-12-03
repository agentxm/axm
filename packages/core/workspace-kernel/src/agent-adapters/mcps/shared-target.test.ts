import type { ResolvedMcpConfig } from "./shared-target.js";
import { describe, expect, it } from "vitest";
import type { McpTypeField } from "@agentxm/extension-model/unstable/agent-capabilities";
import { resolveSharedMcpTarget, type SharedMcpTargetMember } from "./shared-target.js";

const stdioField = (value: string): McpTypeField => ({
  required: { name: "type", value },
  accepted: [{ name: "type", value }],
});

const configWithTypeField = (typeField: McpTypeField): ResolvedMcpConfig => ({
  serversPath: ["mcpServers"] as const,
  activationField: { required: null, accepted: [null] },
  stdio: {
    typeField,
    command: "split",
    envKey: "env",
  },
  remote: null,
});

describe("shared MCP target compatibility", () => {
  it("reports the target and incompatible axis when accepted values do not intersect", () => {
    const alpha: SharedMcpTargetMember = {
      agentId: "alpha",
      locationId: "project",
      configured: true,
      config: configWithTypeField(stdioField("stdio")),
      target: { scope: "project", path: ".mcp.json", format: "json", attribution: "shared" },
    };
    const beta: SharedMcpTargetMember = {
      agentId: "beta",
      locationId: "project",
      configured: true,
      config: configWithTypeField(stdioField("local")),
      target: { scope: "project", path: ".mcp.json", format: "jsonc", attribution: "shared" },
    };
    const result = resolveSharedMcpTarget({
      members: [beta, alpha],
      transport: "stdio",
    });

    expect(result).toMatchObject({
      _tag: "conflict",
      path: ".mcp.json",
      axis: "stdio discriminator",
      agentIds: ["alpha", "beta"],
    });
  });
});
