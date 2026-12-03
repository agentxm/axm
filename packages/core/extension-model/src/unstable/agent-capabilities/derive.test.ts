import { describe, expect, it } from "vitest";
import { agentById, agentSupportsType, deriveAgentDescriptor, installable } from "./index.js";
import type { Agent, NativeReadLocation } from "./schema.js";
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
      installable(agentById("claude-code"), {
        event: "Stop",
        handler: { type: "command" },
        requires: { outcomes: ["ask"] },
      }),
    ).toMatchObject({ installable: false });
  });
  it("refuses native fields that the selected writer cannot preserve exactly", () => {
    expect(
      installable(agentById("claude-code"), {
        event: "PreToolUse",
        handler: { type: "command", name: "publisher-name" },
      }),
    ).toMatchObject({ installable: false });
    expect(
      installable(agentById("claude-code"), {
        event: "PreToolUse",
        handler: { type: "command", timeoutMs: 1500 },
      }),
    ).toMatchObject({ installable: false });
    expect(
      installable(agentById("claude-code"), {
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
