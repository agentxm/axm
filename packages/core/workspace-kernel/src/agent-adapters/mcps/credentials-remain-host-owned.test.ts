import { describe, expect, it } from "@effect/vitest";
import {
  validateMcpConnection,
  projectExpectedEntry,
  configuredMcpCapability,
  type McpConnection,
} from "../index.js";

const credential = "fixture-sensitive-value";
const stdio = { transport: "stdio", command: "server" } as const;
const remote = { transport: "streamable-http", url: "https://example.test/" } as const;

describe("host-owned MCP credentials", () => {
  it.each<{
    rule: string;
    connection: McpConnection;
    code: string;
    path: ReadonlyArray<string | number>;
  }>([
    {
      rule: "a literal in a sensitive environment variable",
      connection: { ...stdio, env: { API_KEY: credential } },
      code: "literal-credential",
      path: ["env", "API_KEY"],
    },
    {
      rule: "a credential flag followed by its value",
      connection: { ...stdio, args: ["--api-key", credential] },
      code: "argument-credential",
      path: ["args", 0],
    },
    {
      rule: "a credential reference in a process argument",
      connection: { ...stdio, args: [{ env: "API_KEY" }] },
      code: "argument-credential",
      path: ["args", 0],
    },
    {
      rule: "a credential reference embedded in a later argument",
      connection: { ...stdio, args: ["start", { template: ["prefix-", { env: "API_KEY" }] }] },
      code: "argument-credential",
      path: ["args", 1],
    },
    {
      rule: "a credential reference in the URL path",
      connection: { ...remote, url: { template: ["https://example.test/", { env: "API_KEY" }] } },
      code: "url-credential",
      path: ["url"],
    },
    {
      rule: "a literal credential in the query",
      connection: { ...remote, url: `https://example.test/?token=${credential}` },
      code: "url-credential",
      path: ["url"],
    },
    {
      rule: "a literal bearer credential",
      connection: { ...remote, headers: { Authorization: `Bearer ${credential}` } },
      code: "literal-credential",
      path: ["headers", "Authorization"],
    },
    {
      rule: "a literal suffix on a symbolic bearer credential",
      connection: {
        ...remote,
        headers: {
          Authorization: { template: ["Bearer ", { env: "ACCESS_TOKEN" }, credential] },
        },
      },
      code: "literal-credential",
      path: ["headers", "Authorization"],
    },
  ])("refuses $rule without echoing it", ({ connection, code, path }) => {
    const findings = validateMcpConnection(connection);
    expect(JSON.stringify(findings)).not.toContain(credential);
    expect(findings).toMatchObject([{ code, path }]);
  });

  it("projects the allowed environment reference without a credential service", () => {
    const connection = { ...stdio, env: { API_KEY: { env: "API_KEY" } } };
    expect(validateMcpConnection(connection)).toEqual([]);
    const capability = configuredMcpCapability("codex");
    if (capability === undefined) throw new Error("Codex capability missing");
    const result = projectExpectedEntry({
      serverName: "fixture",
      entry: { connection },
      ...capability.native.entryDialect,
      envExpansion: capability.native.mcpEnvExpansion,
    });
    expect(result).toMatchObject({ _tag: "projected", entry: { env_vars: ["API_KEY"] } });
  });

  it("allows a symbolic bearer header or native OAuth separately", () => {
    expect(
      validateMcpConnection({
        ...remote,
        headers: { Authorization: { template: ["Bearer ", { env: "ACCESS_TOKEN" }] } },
      }),
    ).toEqual([]);
    expect(validateMcpConnection(remote, { type: "native-oauth" })).toEqual([]);
  });

  it("refuses competing authorization even when the header is symbolic", () => {
    const findings = validateMcpConnection(
      { ...remote, headers: { Authorization: { env: "AUTHORIZATION" } } },
      { type: "native-oauth" },
    );
    expect(findings).toMatchObject([
      { code: "auth-header-conflict", path: ["headers", "Authorization"] },
    ]);
  });
});
