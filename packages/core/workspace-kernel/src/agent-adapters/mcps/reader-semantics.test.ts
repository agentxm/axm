import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import { AGENTS, type McpEntryDialect } from "@agentxm/extension-model/unstable/agent-capabilities";
import { interpretNativeMcpEntry } from "./reader-semantics.js";

const dialect = (id: string): McpEntryDialect => {
  const native = AGENTS.find((agent) => agent.id === id)?.capabilities["mcp-server"].native;
  if (native === undefined || !("entryDialect" in native) || native.entryDialect === null)
    throw new Error(`Missing native MCP dialect for ${id}`);
  return native.entryDialect;
};

describe("native MCP transport interpretation", () => {
  const remote = { url: "https://example.test/mcp", headers: { Authorization: "Bearer example" } };

  it("distinguishes a literal braced placeholder from an expanded one", () => {
    const entry = { type: "local", command: ["node"], environment: { TOKEN: "${TOKEN}" } };
    const common = { entry, config: dialect("opencode"), transports: ["stdio"] as const };
    const literal = interpretNativeMcpEntry({
      ...common,
      envExpansion: { variables: "env-tag", defaults: false },
    });
    const reference = interpretNativeMcpEntry({
      ...common,
      envExpansion: { variables: "braced", defaults: false },
    });
    expect(literal).not.toEqual(reference);
  });

  it("keeps explicit remote transports distinct and rejects missing discriminators", () => {
    const config = dialect("claude-code");
    const http = interpretNativeMcpEntry({
      entry: { ...remote, type: "http" },
      config,
      transports: ["http", "sse"],
    });
    const sse = interpretNativeMcpEntry({
      entry: { ...remote, type: "sse" },
      config,
      transports: ["http", "sse"],
    });
    expect(Option.map(http, (entry) => entry["transport"])).toEqual(Option.some("streamable-http"));
    expect(Option.map(sse, (entry) => entry["transport"])).toEqual(Option.some("sse"));
    expect(interpretNativeMcpEntry({ entry: remote, config, transports: ["http", "sse"] })).toEqual(
      Option.none(),
    );
  });
});
