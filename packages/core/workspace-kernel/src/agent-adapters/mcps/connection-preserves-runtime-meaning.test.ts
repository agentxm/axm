import { describe, expect, it } from "@effect/vitest";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import {
  McpConnectionSchema,
  McpValueSchema,
  normalizeMcpValue,
  validateMcpConnection,
} from "../index.js";

const strict = { onExcessProperty: "error" } as const;
const decode = Schema.decodeUnknownSync(McpConnectionSchema, strict);
const decodeExit = Schema.decodeUnknownExit(McpConnectionSchema, strict);

describe("explicit MCP invocation", () => {
  it.each([
    { transport: "sse", url: "https://example.test/events" },
    { transport: "streamable-http", url: "https://example.test/sse" },
    {
      transport: "stdio",
      command: "/tools/a directory/server",
      args: [
        "a value with spaces",
        "${LITERAL}",
        { env: "INPUT" },
        { template: ["prefix-", { env: "INPUT" }] },
      ],
      cwd: { base: "scope", path: "tools/server" },
      env: { MODE: "${NOT_A_REFERENCE}", TOKEN: { env: "HOST_TOKEN" } },
    },
  ])("round trips $transport without evaluating values", (input) => {
    const connection = decode(input);
    expect(connection).toEqual(input);
    expect(Schema.encodeSync(McpConnectionSchema)(connection)).toEqual(input);
  });

  it.each([
    ["a missing transport", { command: "node", args: ["server.js"] }],
    ["a URL on stdio", { transport: "stdio", command: "node", url: "https://example.test" }],
    [
      "an environment on SSE",
      { transport: "sse", url: "https://example.test", env: { INPUT: "value" } },
    ],
    [
      "an absolute path relative to the scope",
      { transport: "stdio", command: "node", cwd: { base: "scope", path: "/absolute" } },
    ],
    [
      "a relative path with an absolute base",
      { transport: "stdio", command: "node", cwd: { base: "absolute", path: "relative" } },
    ],
    [
      "an empty argument template",
      { transport: "stdio", command: "node", args: [{ template: [] }] },
    ],
    ["an empty environment name", { transport: "stdio", command: "node", args: [{ env: "" }] }],
    [
      "a nested argument template",
      { transport: "stdio", command: "node", args: [{ template: [{ template: ["nested"] }] }] },
    ],
  ] as const)("refuses %s", (_reason, input) => {
    expect(Exit.hasFails(decodeExit(input))).toBe(true);
  });

  it("normalizes only explicitly authored concatenation", () => {
    expect(normalizeMcpValue({ template: ["one", "two"] })).toBe("onetwo");
    expect(normalizeMcpValue({ template: ["one", "two", { env: "INPUT" }] })).toEqual({
      template: ["onetwo", { env: "INPUT" }],
    });
    expect(Schema.decodeUnknownSync(McpValueSchema)("${INPUT}")).toBe("${INPUT}");
  });

  it("reserves request parameter headers case-insensitively and allows vendor headers", () => {
    const connection = decode({
      transport: "streamable-http",
      url: "https://example.test/mcp",
      headers: { "McP-PaRaM-Region": "sentinel-private", "X-Mcp-Param-Region": "west" },
    });
    const findings = validateMcpConnection(connection);
    expect(findings).toEqual([
      expect.objectContaining({
        code: "protocol-parameter-header",
        path: ["headers", "McP-PaRaM-Region"],
        message: expect.stringContaining("McP-PaRaM-Region"),
      }),
    ]);
    expect(JSON.stringify(findings)).not.toContain("sentinel-private");
  });

  it("refuses sensitive and host-owned headers without echoing rejected values", () => {
    const connection = decode({
      transport: "streamable-http",
      url: "https://example.test?token=sentinel-private",
      headers: {
        Authorization: "sentinel-private",
        "Mcp-Method": "tools/call",
        X: "sentinel-private\r\nInjected: true",
        x: "duplicate",
      },
    });
    const findings = validateMcpConnection(connection, { type: "native-oauth" });
    expect(findings.map(({ code }) => code)).toEqual(
      expect.arrayContaining([
        "url-credential",
        "literal-credential",
        "protocol-header",
        "header-newline",
        "duplicate-header",
        "auth-header-conflict",
      ]),
    );
    expect(JSON.stringify(findings)).not.toContain("sentinel-private");
  });
});
