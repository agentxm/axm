import { describe, expect, it } from "vitest";
import {
  agentById,
  agentCapabilityStatus,
  agentSupportsType,
  axmIntegrationStatus,
  canonicalHookCoverage,
  capabilityInstallability,
  makeAgentCatalogCapability,
  deriveAgentDescriptor,
  deriveSkillConvention,
  evaluateHookInstallability,
  listCapabilities,
  getSupportedAgentsForExtension,
  getSupportedAgentsForExtensionTypes,
  getSupportedAgentsForExtensionType,
  getSupportedExtensionTypesForAgent,
  makeAgentCatalogEntry,
  toNativeAgent,
  type Agent,
  type NativeReadLocation,
} from "./index.js";
import { isConfigurableAgentId } from "./identity.js";

const projectLocation = (
  path: string,
  shape: "directory" | "file" = "directory",
): NativeReadLocation => ({
  scope: "project",
  root: "project",
  path,
  shape,
  role: "primary",
  status: "canonical",
  applicability: { kind: "always" },
  provenance: { kind: "capability-sources" },
});
const unsupportedCapability = {
  native: {
    availability: { via: "none" },
    vendorStatus: { state: "active" },
    notes: null,
    docs: [],
    sources: [],
  },
  axm: {
    status: "unsupported",
    writer: null,
  },
} as const;
const unsupportedHookCapability = {
  ...unsupportedCapability,
  axm: {
    status: "unsupported",
    writer: null,
  },
} as const;
const baseAgent = {
  id: "codex",
  name: "Sample Agent",
  vendor: "Example",
  homepage: "https://example.com",
  interfaces: ["cli"],
  family: null,
  rootDir: ".sample",
  lifecycle: { state: "active" },
  detection: { project: { markers: [] }, user: { markers: [] } },
  docs: [],
  capabilities: {
    skill: {
      native: {
        standardsCompliance: "full",
        convention: "vendor",
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: null,
        docs: [],
        sources: ["https://example.com/skills"],
        scopes: ["project"],
        locations: [projectLocation(".sample/skills")],
      },
      axm: {
        status: "supported",
        writer: null,
      },
    },
    "mcp-server": unsupportedCapability,
    subagent: unsupportedCapability,
    hook: unsupportedHookCapability,
  },
  instructions: unsupportedCapability,
  permissions: unsupportedCapability,
} satisfies Agent;
describe("agent capability derivation", () => {
  it("requires support for every Pack member before selecting an agent", () => {
    const catalog = [baseAgent];
    expect(getSupportedExtensionTypesForAgent(baseAgent)).toEqual(["skill"]);
    expect(getSupportedAgentsForExtensionType("skill", catalog)).toEqual(catalog);
    expect(getSupportedAgentsForExtensionTypes([], catalog)).toEqual([]);
    expect(
      getSupportedAgentsForExtension({ type: "pack", memberTypes: ["skill", "rule"] }, catalog),
    ).toEqual([]);
  });

  it("distinguishes native availability from support in AXM projections", () => {
    expect(listCapabilities(baseAgent).map(({ type }) => type)).toEqual(["skill"]);
    const skill = baseAgent.capabilities.skill;
    expect(agentCapabilityStatus(skill)).toBe("native");
    expect(axmIntegrationStatus(skill)).toBe("supported");
    expect(toNativeAgent(baseAgent).capabilities.skill).toEqual(skill.native);
    const entry = makeAgentCatalogCapability(baseAgent, skill);
    expect(entry.installability.status).toBe("conditional");
    expect(entry.axm.verification).toBeNull();
    expect(makeAgentCatalogEntry(baseAgent).capabilities.skill).toEqual(entry);
  });

  it("reports no installable hooks for agents without a native hook system", () => {
    expect(capabilityInstallability(baseAgent, baseAgent.capabilities.hook).status).toBe(
      "unsupported",
    );
    expect(canonicalHookCoverage(baseAgent)).toEqual({
      events: [],
      tools: [],
      mechanism: [],
      matcherKinds: [],
      decision: [],
    });
  });

  it("uses canonical event names for native hook coverage", () => {
    const coverage = canonicalHookCoverage(agentById("claude-code"));
    expect(coverage.events).toContain("tool.pre");
    expect(coverage.events).not.toContain("PreToolUse");
  });

  it("keeps hosted agents out of filesystem descriptors", () => {
    const hosted = agentById("chatgpt");
    expect(isConfigurableAgentId(hosted.id)).toBe(false);
    expect(() => deriveAgentDescriptor(hosted)).toThrow("non-configurable");
    expect(deriveSkillConvention(".agents/skills/review")).toBe("universal");
    expect(deriveSkillConvention(".agents/skills-backup")).toBe("vendor");
  });

  it("does not count AXM support without native availability as support", () => {
    expect(
      agentSupportsType(
        {
          ...baseAgent,
          capabilities: {
            ...baseAgent.capabilities,
            skill: {
              ...baseAgent.capabilities.skill,
              native: {
                ...baseAgent.capabilities.skill.native,
                availability: { via: "none" },
              },
            },
          },
        },
        "skill",
      ),
    ).toBe(false);
  });
  it("rejects an unsupported native decision outcome during hook installability checks", () => {
    expect(
      evaluateHookInstallability(agentById("claude-code"), {
        event: "Stop",
        handler: { type: "command" },
        requires: { outcomes: ["ask"] },
      }),
    ).toMatchObject({ installable: false });
  });
  it("refuses native fields that the selected writer cannot preserve exactly", () => {
    expect(
      evaluateHookInstallability(agentById("claude-code"), {
        event: "PreToolUse",
        handler: { type: "command", name: "publisher-name" },
      }),
    ).toMatchObject({ installable: false });
    expect(
      evaluateHookInstallability(agentById("claude-code"), {
        event: "PreToolUse",
        handler: { type: "command", timeoutMs: 1500 },
      }),
    ).toMatchObject({ installable: false });
    expect(
      evaluateHookInstallability(agentById("claude-code"), {
        event: "PreToolUse",
        handler: { type: "command", timeoutMs: 2000 },
      }),
    ).toMatchObject({ installable: true });
  });
  it("derives descriptors with explicit rootDir and own-file instructions", () => {
    expect(
      deriveAgentDescriptor({
        ...baseAgent,
        rootDir: ".sample-root",
        capabilities: {
          ...baseAgent.capabilities,
          subagent: {
            native: {
              availability: { via: "native" },
              vendorStatus: { state: "active" },
              notes: null,
              docs: [],
              sources: ["https://example.com/subagents"],
              scopes: ["project"],
              locations: [projectLocation(".sample/agents")],
            },
            axm: {
              status: "supported",
              writer: null,
            },
          },
        },
        instructions: {
          native: {
            standardsCompliance: "parity",
            convention: "vendor",
            availability: { via: "native" },
            vendorStatus: { state: "active" },
            notes: null,
            docs: [],
            sources: ["https://example.com/instructions"],
            scopes: ["project"],
            kind: "own-file",
            locations: [projectLocation("SAMPLE.md", "file")],
            nestedDiscovery: true,
            importSyntax: "at-path",
          },
          axm: {
            status: "supported",
            writer: null,
          },
        },
      }),
    ).toEqual({
      id: "codex",
      name: "Sample Agent",
      rootDir: ".sample-root",
      skills: {
        locations: [projectLocation(".sample/skills")],
        scopes: ["project"],
        writerSupported: true,
      },
      detection: {
        project: {
          markers: [{ kind: "dir", path: ".sample-root", signal: "definitive", note: null }],
        },
        user: { markers: [] },
      },
      subagents: {
        locations: [projectLocation(".sample/agents")],
        scopes: ["project"],
        writerSupported: true,
      },
      instructions: {
        kind: "own-file",
        locations: [projectLocation("SAMPLE.md", "file")],
        scopes: ["project"],
        writerSupported: true,
        importSyntax: "at-path",
      },
    });
  });
  it("uses catalog attribution rather than reader count for MCP detection", () => {
    const cursor = agentById("cursor");
    const capability = cursor.capabilities["mcp-server"];
    if (!("transports" in capability.native))
      throw new Error("Cursor MCP native locations are required");
    const synthetic = {
      ...cursor,
      capabilities: {
        ...cursor.capabilities,
        "mcp-server": {
          ...capability,
          native: {
            ...capability.native,
            locations: capability.native.locations.map((location) => ({
              ...location,
              attribution: "shared" as const,
            })),
          },
        },
      },
    } satisfies Agent;

    const projectFiles = deriveAgentDescriptor(synthetic).detection.project.markers.flatMap(
      (marker) => (marker.kind === "file" ? [marker.path] : []),
    );
    expect(projectFiles).not.toContain(".cursor/mcp.json");
  });
});
