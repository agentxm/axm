import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import {
  AGENTS,
  AGENTS_BY_ID,
  deriveAgentDescriptor,
  McpExtensionCapabilitySchema,
} from "./index.js";

export const specification = defineSpecification({
  requirement: "agents/catalog/native-config-readers-are-independent",
  title: "Native configuration readers remain distinct from AXM writer support",
  statement:
    "AXM shall expose documented native configuration locations independently of writer support, declare scope, root, file shape, conditions, and evidence for each location, represent unknown locations without inventing paths, and require writer selections to reference canonical native declarations and native entry dialects without duplicating those contracts.",
  class: "functional",
  role: "experience",
  goals: ["agent-interoperability", "workspace-intent-fidelity"],
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("independent native configuration readers", () => {
  const decode = Schema.decodeUnknownSync(McpExtensionCapabilitySchema, {
    onExcessProperty: "error",
  });
  for (const id of ["antigravity", "antigravity-cli"] as const) {
    it(`exposes shared configuration, ancestor rules and manual integration limits for ${id}`, () => {
      const agent = AGENTS_BY_ID[id];
      const mcp = decode(agent.capabilities["mcp-server"]);
      expect(mcp.native).toMatchObject({
        transports: ["stdio", "http"],
        locations: [
          { scope: "project", path: ".agents/mcp_config.json", attribution: "shared" },
          { scope: "user", path: ".gemini/config/mcp_config.json", attribution: "shared" },
        ],
        entryDialect: {
          stdio: { cwdKey: "cwd" },
          remote: {
            urlKey: { "streamable-http": "serverUrl" },
            urlAliases: { "streamable-http": ["url"] },
          },
        },
      });
      expect(agent.instructions.native).toMatchObject({
        nestedDiscovery: false,
        ancestorDiscovery: "repository-root",
        maxFileBytes: 24000,
        importSyntax: "at-link",
        locations: expect.arrayContaining(
          [
            "AGENTS.md",
            "GEMINI.md",
            ".agents/AGENTS.md",
            ".agents/GEMINI.md",
            ".gemini/config/AGENTS.md",
            ".gemini/config/GEMINI.md",
            ".gemini/AGENTS.md",
            ".gemini/GEMINI.md",
          ].map((path) => expect.objectContaining({ path, shape: "file" })),
        ),
      });
      expect(agent.capabilities.hook.axm).toMatchObject({ status: "unsupported", writer: null });
      expect(agent.permissions.axm.writer).toBeNull();
    });
  }

  it("rejects aliases that make the reader's endpoint ambiguous", () => {
    const capability = AGENTS_BY_ID.antigravity.capabilities["mcp-server"];
    const native = capability.native;
    if (!("entryDialect" in native) || native.entryDialect?.remote == null)
      throw new Error("Antigravity remote dialect is required");
    const { entryDialect } = native;
    for (const key of ["serverUrl", "command"])
      expect(() =>
        decode({
          ...capability,
          native: {
            ...native,
            entryDialect: {
              ...entryDialect,
              remote: { ...entryDialect.remote, urlAliases: { "streamable-http": [key] } },
            },
          },
        }),
      ).toThrow();
  });

  it("keeps the Grok Build CLI configuration reports separate from AXM writers and detection", () => {
    const cli = AGENTS_BY_ID["grok-cli"];
    for (const [capability, path, keyPath] of [
      [cli.capabilities["mcp-server"], ".grok/config.toml", ["mcp_servers"]],
      [cli.permissions, ".grok/config.toml", ["permission"]],
      [cli.capabilities.hook, ".grok/hooks/<name>.json", ["hooks"]],
    ] as const) {
      expect(capability.axm).toMatchObject({ status: "unsupported", writer: null });
      for (const scope of ["project", "user"]) {
        expect(capability.native).toMatchObject({
          availability: { via: "native" },
          locations: expect.arrayContaining([
            expect.objectContaining({
              path,
              scope,
              keyPath,
              role: "primary",
              format: path.endsWith(".toml") ? "toml" : "json",
            }),
          ]),
        });
      }
    }
    for (const { markers } of Object.values(deriveAgentDescriptor(cli).detection)) {
      for (const marker of markers) {
        if (marker.kind !== "executable")
          expect(marker.path).not.toMatch(/<|\.cursor|\.claude|\.mcp\.json/u);
      }
    }
    for (const capability of [
      cli.capabilities.skill,
      cli.capabilities.hook,
      cli.capabilities["mcp-server"],
      cli.instructions,
    ]) {
      expect(capability.native).toMatchObject({
        locations: expect.arrayContaining([
          expect.objectContaining({
            status: "compat",
            role: "additional",
            applicability: expect.objectContaining({ kind: "conditional" }),
          }),
        ]),
      });
    }
  });
  it("keeps Desktop imports separate from the files AXM owns", () => {
    const desktop = AGENTS_BY_ID.cursor;
    for (const scope of ["project", "user"]) {
      expect(desktop.capabilities.skill.native.locations).toContainEqual(
        expect.objectContaining({
          scope,
          path: ".grok/skills",
          role: "additional",
          status: "compat",
          applicability: expect.objectContaining({ kind: "conditional" }),
        }),
      );
      expect(desktop.capabilities.subagent.native).toMatchObject({
        locations: expect.arrayContaining([
          expect.objectContaining({
            scope,
            path: ".grok/agents",
            role: "additional",
            applicability: expect.objectContaining({ kind: "conditional" }),
          }),
        ]),
      });
      expect(desktop.permissions.native).toMatchObject({
        locations: expect.arrayContaining([
          expect.objectContaining({
            scope,
            path: ".cursor/permissions.json",
            role: "primary",
          }),
        ]),
      });
    }
    expect(desktop.capabilities.hook.axm.writer?.locationIds).toEqual(["project", "user"]);
    expect(desktop.capabilities["mcp-server"].axm.writer?.config.locationIds).toEqual([
      "project",
      "user",
    ]);
  });

  it("retains known readers when AXM cannot write them", () => {
    const original = AGENTS_BY_ID.cursor.capabilities["mcp-server"];
    const capability = decode({
      ...original,
      axm: {
        status: "unsupported",
        writer: null,
        reason: "The current writer cannot preserve this configuration.",
      },
    });
    expect(capability.native).toEqual(original.native);
    expect(capability.axm.writer).toBeNull();
  });
  it("binds OpenCode's verified writer to documented nested MCP readers and the XDG root", () => {
    const capability = decode(AGENTS_BY_ID.opencode.capabilities["mcp-server"]);
    expect(capability.axm.writer).toEqual({ config: { locationIds: ["project", "user"] } });
    expect(capability.native).toMatchObject({
      mcpEnvExpansion: { variables: "env-tag", defaults: false },
      entryDialect: {
        stdio: { command: "array", envKey: "environment" },
        remote: { urlKey: { "streamable-http": "url" } },
      },
      locations: expect.arrayContaining([
        expect.objectContaining({
          scope: "user",
          root: "xdg-config",
          path: "opencode/opencode.json",
          keyPath: ["mcp", "servers"],
        }),
        expect.objectContaining({
          scope: "project",
          root: "project",
          path: ".opencode/opencode.jsonc",
          format: "jsonc",
          keyPath: ["mcp", "servers"],
        }),
      ]),
    });
  });
  it("keeps unknown native locations distinct from unavailable native capability", () => {
    const original = AGENTS_BY_ID.cursor.capabilities["mcp-server"];
    const capability = decode({
      ...original,
      native: { ...original.native, locations: [] },
      axm: {
        status: "unsupported",
        writer: null,
        reason: "Native location is not verified.",
      },
    });
    expect(capability.native).toMatchObject({
      availability: { via: "native" },
      scopes: ["user", "project"],
      locations: [],
    });
  });
  it("refuses a writer that names a location absent from native evidence", () => {
    const capability = AGENTS_BY_ID.cursor.capabilities["mcp-server"];
    if (capability.axm.writer === null) throw new Error("Cursor writer fixture is required");
    expect(() =>
      decode({
        ...capability,
        axm: {
          ...capability.axm,
          writer: {
            config: {
              ...capability.axm.writer.config,
              locationIds: ["undeclared-location"],
            },
          },
        },
      }),
    ).toThrow("declared native config location ids");
  });
  it("keeps every supported writer path in exactly one scoped declaration", () => {
    for (const agent of AGENTS) {
      const capability = agent.capabilities["mcp-server"];
      if (capability.axm.writer === null || !("locations" in capability.native)) continue;
      for (const id of capability.axm.writer.config.locationIds) {
        const declarations = capability.native.locations.filter((location) => location.id === id);
        expect(declarations, `${agent.id}:${id}`).toHaveLength(1);
        expect(declarations[0]).toMatchObject({ shape: "file" });
        expect(declarations[0]?.keyPath?.length).toBeGreaterThan(0);
        expect(declarations[0]?.path.startsWith("~/")).toBe(false);
      }
    }
  });
});
