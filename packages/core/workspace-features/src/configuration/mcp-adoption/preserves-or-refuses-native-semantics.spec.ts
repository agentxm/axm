import { defineSpecification } from "@agentxm/specification-metadata";
import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import { CONFIGURABLE_AGENTS_BY_ID } from "@agentxm/extension-model/unstable/agent-capabilities";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { preflightMcpAdoptions, type McpNativeSource } from "./preflight.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/adopt/preserves-or-refuses-native-semantics",
  title: "Native MCP adoption preserves or refuses every invocation field",
  statement:
    "AXM shall adopt native MCP configuration only when every field's supported transport, literal or symbolic value, activation and directory meaning can be preserved, and shall report unsupported fields and literal credentials without silently replacing or dropping them.",
  class: "functional",
  role: "interface",
  goals: ["workspace-intent-fidelity", "agent-interoperability"],
  methods: ["decision-table", "example"],
  derivedFrom: [],
  supersedes: ["cli/mcps/import/preserves-or-refuses-native-semantics"],
  assumptions: [],
  openQuestions: [],
});

const source = (
  agentId: ConfigurableAgentId,
  servers: Readonly<Record<string, unknown>>,
): McpNativeSource => {
  const native = CONFIGURABLE_AGENTS_BY_ID[agentId].capabilities["mcp-server"].native;
  if (!("entryDialect" in native) || native.entryDialect === null)
    throw new Error("Fixture needs a native MCP dialect");
  return {
    agentId,
    dialect: native.entryDialect,
    workspaceRoot: "/workspace",
    fingerprint: "observed-document",
    filePath: `/workspace/${agentId}.json`,
    serversPath: ["mcpServers"],
    target: { scope: "project", path: `${agentId}.json`, format: "json", attribution: "agent" },
    ...(!("mcpEnvExpansion" in native) || native.mcpEnvExpansion === undefined
      ? {}
      : { envExpansion: native.mcpEnvExpansion }),
    servers,
  };
};
const inspect = (...sources: ReadonlyArray<McpNativeSource>) =>
  preflightMcpAdoptions({
    configuredNames: new Set(),
    now: DateTime.makeUnsafe("2026-10-02T00:00:00Z"),
    sources,
  });

describe("lossless native MCP import preflight", () => {
  for (const id of ["antigravity", "antigravity-cli"] as const) {
    it(`adopts one HTTP endpoint or an absolute native working directory for ${id}`, () => {
      const url = "https://example.test/mcp";
      for (const key of ["url", "serverUrl"]) {
        const imported = inspect(source(id, { demo: { [key]: url, disabled: true } }));
        expect(imported.conflicts).toEqual([]);
        expect(imported.candidates[0]).toMatchObject({
          enabled: false,
          definition: { transport: "streamable-http", url },
        });
      }
      const local = inspect(source(id, { demo: { command: "node", cwd: "/opt/tools" } }));
      expect(local.candidates[0]?.definition).toMatchObject({
        transport: "stdio",
        command: "node",
        cwd: { base: "absolute", path: "/opt/tools" },
      });
      for (const demo of [
        { url, serverUrl: url },
        { url, command: "node" },
        { url, type: "sse" },
        { url, oauth: {} },
        { url, disabledTools: ["edit"] },
        { command: "node", cwd: "." },
      ]) {
        const refused = inspect(source(id, { demo }));
        expect(refused.candidates).toEqual([]);
        expect(refused.conflicts).toHaveLength(1);
      }
    });
  }

  it("retains literal values and decodes only the source host's references", () => {
    const result = inspect(
      source("opencode", {
        demo: {
          type: "local",
          command: ["node", "literal ${VALUE}"],
          environment: { MODE: "literal", TOKEN: "{env:HOST_TOKEN}" },
          disabled: true,
        },
      }),
    );
    expect(result.conflicts).toEqual([]);
    expect(result.candidates[0]).toMatchObject({
      enabled: false,
      definition: {
        transport: "stdio",
        command: "node",
        args: ["literal ${VALUE}"],
        env: { MODE: "literal", TOKEN: { env: "HOST_TOKEN" } },
      },
    });
  });

  it("leaves request-owned parameter headers with the native client", () => {
    const result = inspect(
      source("claude-code", {
        demo: {
          type: "http",
          url: "https://example.test/mcp",
          headers: { "Mcp-PARAM-Region": "sentinel-private" },
        },
      }),
    );
    expect(result.candidates).toEqual([]);
    expect(result.conflicts[0]?.reason).toContain("Mcp-PARAM-Region");
    expect(result.conflicts[0]?.reason).not.toContain("sentinel-private");
  });

  it("deduplicates equivalent host spellings without replacing exact adoption snapshots", () => {
    const a = source("claude-code", {
      demo: {
        type: "http",
        url: "https://example.test/mcp",
        headers: { Authorization: "Bearer ${TOKEN}" },
      },
    });
    const b = source("codex", {
      demo: { url: "https://example.test/mcp", bearer_token_env_var: "TOKEN" },
    });
    const result = inspect(a, b);
    expect(result.conflicts).toEqual([]);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]?.adoptions).toHaveLength(2);
    expect(result.candidates[0]?.definition).toEqual({
      transport: "streamable-http",
      url: "https://example.test/mcp",
      headers: { Authorization: { template: ["Bearer ", { env: "TOKEN" }] } },
    });
  });

  it.each(["oauth", "unrecognizedVendorFlag"])("refuses unaccounted native field %s", (key) => {
    const result = inspect(
      source("claude-code", { demo: { type: "stdio", command: "node", [key]: "not-canonical" } }),
    );
    expect(result.candidates).toEqual([]);
    expect(result.conflicts).toHaveLength(1);
  });

  it("does not replace literal credentials with invented references", () => {
    const result = inspect(
      source("claude-code", {
        demo: { type: "stdio", command: "node", env: { TOKEN: "private-sentinel" } },
      }),
    );
    expect(result.candidates).toEqual([]);
    expect(result.conflicts).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain("private-sentinel");
  });

  it("blocks credential arguments even when native interpolation could expand them", () => {
    const result = inspect(
      source("claude-code", {
        demo: { type: "stdio", command: "node", args: ["--token", "${TOKEN}"] },
      }),
    );
    expect(result.candidates).toEqual([]);
    expect(result.conflicts[0]?.reason).toContain("process arguments");
  });

  it("keeps SSE explicit without interpreting endpoint suffixes", () => {
    const result = inspect(
      source("claude-code", {
        http: { type: "http", url: "https://example.test/sse" },
        events: { type: "sse", url: "https://example.test/events" },
      }),
    );
    expect(result.conflicts).toEqual([]);
    expect(result.candidates.map(({ definition }) => definition.transport)).toEqual([
      "sse",
      "streamable-http",
    ]);
  });

  it("refuses an ambiguous implicit remote transport", () => {
    const result = inspect(source("cursor", { demo: { url: "https://example.test/sse" } }));
    expect(result.candidates).toEqual([]);
    expect(result.conflicts).toHaveLength(1);
  });

  it("retains absolute Pi cwd and blocks unresolved session-directory defaults", () => {
    const result = inspect(
      source("pi", {
        explicit: { command: "node", cwd: "/tools/server" },
        implicit: { command: "node" },
      }),
    );
    expect(result.candidates[0]?.definition).toMatchObject({
      cwd: { base: "absolute", path: "/tools/server" },
    });
    expect(result.conflicts.map(({ name }) => name)).toEqual(["implicit"]);
  });

  it("reports non-object entries rather than silently skipping them", () => {
    const result = inspect(source("claude-code", { broken: false }));
    expect(result.conflicts.map(({ name }) => name)).toEqual(["broken"]);
  });
});
