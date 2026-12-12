---
type: Checklist
title: MCP servers
description: Evaluate whether Effect MCP tools advertise accurate contracts, isolate calls, and return compatible results to each client.
tags: [effect, effect-v4, mcp, tools, toolkit, protocols, middleware, visibility, tool-results, streamable-http, sessions]
status: stable
sources:
  - id: effect-tool
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Tool.ts
    title: Effect 4.2.1 Tool schemas and annotations
  - id: applied-devtools
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/ui/devtools/src/internal/mcp.ts
    title: Effect UI DevTools 4.2.1 toolkit registration
  - id: effect-mcp
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/McpServer.ts
    title: Effect 4.2.1 McpServer registration and result encoding
  - id: effect-mcp-strict
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/McpServer.test.ts
    title: Effect 4.2.1 MCP strict input tests
  - id: effect-mcp-guide
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/MCP.md
    title: Effect 4.2.1 MCP migration and tool sources
  - id: effect-request
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/RequestDependencies.test.ts
    title: Effect 4.2.1 request dependency tests
  - id: effect-mcp-http
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/LayerHttpRequestScoped.test.ts
    title: Effect 4.2.1 request-scoped transport tests
  - id: effect-mcp-test
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/McpTest.test.ts
    title: Effect 4.2.1 McpTest scenarios
  - id: effect-mcp-failure
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/McpSchema.ts
    title: Effect 4.2.1 MCP tool failure classifications
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# MCP servers

- [ ] Define input, success and declared error schemas on `Tool`. Register the
  same `Toolkit` the handlers implement and inspect what the client
  discovers.[^effect-tool][^applied-devtools]
- [ ] Test unknown input fields against the advertised schema. With
  `Tool.Strict` enabled, use an Effect Schema. Registration rejects strict
  validation of raw dynamic JSON Schema.[^effect-mcp][^effect-mcp-strict]
- [ ] Validate arguments in a dynamic tool source. Its `call` can run without
  a prior `list` and skips the server's toolkit parameter validation.[^effect-mcp-guide]
- [ ] Check annotations against side effects. `readOnlyHint` defaults to false.
  Without an explicit `Tool.Destructive`, the destructive hint is the inverse
  of the read-only hint.[^effect-tool]
- [ ] Keep registration dependencies separate from services supplied per call by
  `McpServer.middleware`. Test overlapping calls with distinct request values.
  Supply services needed for visibility checks outside those checks.[^effect-request]
- [ ] Verify the advertised `outputSchema` matches `structuredContent`. A
  success schema with top-level `type: "string"` omits both. Wrap it in a
  struct for typed results. On revision 2026-07-28, clients of plain string
  tools omit `schema` and check `isError` before reading `content`.[^effect-mcp-guide]
- [ ] Check model-facing `content` separately. A toolkit `content` mapper takes
  precedence over `toModelOutput` and omits the output schema and successful
  structured result. Verify failures bypass both mappings.[^effect-mcp]
- [ ] Exercise each supported protocol revision. Limit native `content` blocks
  to its capabilities and check the text fallback for unsupported
  `toModelOutput` parts.[^effect-mcp]
- [ ] Match the transport to its lifetime. In Effect 4.2.1,
  `McpServer.layerHttpRequestScoped` runs a server per POST with shared
  registrations and accepts only `v2026_07_28`. Use `layerHttp` for sessions
  or subscriptions. Test cleanup on disconnect.[^effect-mcp-guide][^effect-mcp-http]
- [ ] Use `McpTest` to distinguish declared failures, middleware errors and
  malformed tool arguments. A decoding failure returns JSON-RPC `-32602`
  before revision 2025-11-25 and an `isError` result classified as
  `invalidInput` from that revision onward.[^effect-mcp-test][^effect-mcp-failure]

See [Agent Skills](agent-skills.md) for exposing a skill and its supporting files.

[^effect-tool]: [Effect 4.2.1 Tool schemas and annotations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Tool.ts).

[^applied-devtools]: [Effect UI DevTools 4.2.1 toolkit registration](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/ui/devtools/src/internal/mcp.ts).

[^effect-mcp]: [Effect 4.2.1 McpServer registration and result encoding](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/McpServer.ts).

[^effect-mcp-strict]: [Effect 4.2.1 MCP strict input tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/McpServer.test.ts).

[^effect-mcp-guide]: [Effect 4.2.1 MCP migration and tool sources](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/MCP.md).

[^effect-request]: [Effect 4.2.1 request dependency tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/RequestDependencies.test.ts).

[^effect-mcp-http]: [Effect 4.2.1 request-scoped transport tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/LayerHttpRequestScoped.test.ts).

[^effect-mcp-test]: [Effect 4.2.1 McpTest scenarios](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/McpTest.test.ts).

[^effect-mcp-failure]: [Effect 4.2.1 MCP tool failure classifications](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/McpSchema.ts).
