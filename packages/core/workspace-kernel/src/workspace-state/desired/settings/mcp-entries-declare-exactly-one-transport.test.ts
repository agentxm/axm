import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";
import { SettingsSchema } from "../../index.js";

const source = "@acme/mcps/tool@^1.0.0";
const stdio = { transport: "stdio", command: "node" };
const strict = { onExcessProperty: "error" } as const;
const decodeExit = Schema.decodeUnknownExit(SettingsSchema, strict);

describe("MCP entry authority", () => {
  it.each([
    ["a bare source string", source],
    ["a top-level command", { command: "node", args: ["server.js"] }],
    ["a top-level URL", { url: "https://example.test/mcp" }],
    ["a source alongside an inline command", { source, connection: stdio }],
    ["bindings on an inline command", { connection: stdio, bindings: [] }],
    ["a URL on a stdio transport", { connection: { ...stdio, url: "https://example.test" } }],
    ["a literal environment on a source", { source, env: { TOKEN: "sentinel-private" } }],
    ["unrecognized options on a disabled member", { enabled: false, arbitraryNativeOptions: true }],
    ["an empty entry", {}],
    [
      "a literal authorization header",
      {
        connection: {
          transport: "streamable-http",
          url: "https://example.test",
          headers: { Authorization: "sentinel-private" },
        },
      },
    ],
  ] as const)("refuses %s without disclosing private values", (_label, entry) => {
    const result = decodeExit({ mcpServers: { tool: entry } });
    const failure = Option.getOrThrow(Exit.findErrorOption(result));
    expect(failure.message).not.toContain("sentinel-private");
    expect(String(result)).not.toContain("sentinel-private");
  });

  it.each([
    ["a sourced extension", { source }],
    [
      "an inline command with a single spaced argument",
      { connection: { ...stdio, args: ["a value"] } },
    ],
    [
      "an inline SSE connection with native OAuth",
      {
        connection: { transport: "sse", url: "https://example.test/events" },
        auth: { type: "native-oauth" },
      },
    ],
    ["a disabled Pack member", { enabled: false }],
    [
      "a Pack member's remote distribution and symbolic binding",
      {
        distribution: {
          kind: "remote",
          transport: "streamable-http",
          url: "https://example.test/mcp",
        },
        bindings: [{ target: { kind: "header", name: "Authorization" }, value: { env: "TOKEN" } }],
      },
    ],
  ] as const)("preserves %s", (_label, entry) => {
    const input = { mcpServers: { tool: entry } };
    const settings = Schema.decodeUnknownSync(SettingsSchema, strict)(input);
    expect(Schema.encodeSync(SettingsSchema)(settings)).toEqual(input);
  });
});
