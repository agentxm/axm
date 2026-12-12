---
type: Checklist
title: MCP servers
description: Evaluate whether Effect MCP tools advertise accurate contracts, isolate calls, and return compatible results to each client.
tags: [effect, effect-v4, mcp, tools, toolkit, protocols, middleware]
status: stable
sources:
  - id: effect-mcp
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/McpServer.ts
    title: Effect 4.2.1 McpServer registration and result encoding
  - id: effect-tool
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Tool.ts
    title: Effect 4.2.1 Tool schemas and annotations
  - id: effect-request
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/RequestDependencies.test.ts
    title: Effect 4.2.1 request dependency tests
  - id: effect-mcp-test
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/McpTest.test.ts
    title: Effect 4.2.1 McpTest scenarios
  - id: applied-devtools
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/ui/devtools/src/internal/mcp.ts
    title: Effect UI DevTools 4.2.1 toolkit registration
generated: { by: codex/gpt-6, at: 2026-12-12T03:21:33Z }
---

# MCP servers

- [ ] Define input, success, and declared error schemas on `Tool`. Register the
  same `Toolkit` the handlers implement and inspect what the client
  discovers.[^effect-tool][^applied-devtools]
- [ ] Check read-only and destructive annotations against actual side effects,
  including defaults when annotations are omitted.
- [ ] Keep registration dependencies separate from services supplied per call by
  `McpServer.middleware`. Test overlapping calls with distinct request
  values.[^effect-request]
- [ ] Verify the advertised `outputSchema` matches `structuredContent`. A
  top-level string success normally omits both. Wrap it in a struct when clients
  require a typed result.[^effect-mcp]
- [ ] Check model-facing `content` separately. A toolkit `content` mapper takes
  precedence over `toModelOutput` and omits the output schema and successful
  structured result. Verify failures bypass both mappings.
- [ ] Exercise every supported protocol revision with its negotiated
  capabilities. Check native content blocks and the fallback for unsupported
  model output parts.
- [ ] Verify transport lifetime and cleanup with the installed adapter. Keep any
  local patches or host-specific options explicit in the integration tests.
- [ ] Use `McpTest` to exercise discovery, successful calls, malformed input,
  declared tool failures, and middleware errors. Check protocol errors
  separately from tool results.[^effect-mcp-test]

## Resources

- [Effect 4.2.1 McpServer registration and result encoding](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/McpServer.ts)
- [Effect 4.2.1 Tool schemas and annotations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Tool.ts)
- [Effect 4.2.1 request dependency tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/RequestDependencies.test.ts)
- [Effect 4.2.1 McpTest scenarios](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/McpTest.test.ts)
- [Effect UI DevTools 4.2.1 toolkit registration](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/ui/devtools/src/internal/mcp.ts)

See [Agent Skills](agent-skills.md) for exposing a skill and its supporting files.

[^effect-mcp]: Effect 4.2.1 McpServer registration and result encoding.

[^effect-tool]: Effect 4.2.1 Tool schemas and annotations.

[^effect-request]: Effect 4.2.1 request dependency tests.

[^effect-mcp-test]: Effect 4.2.1 McpTest scenarios.

[^applied-devtools]: Effect UI DevTools 4.2.1 toolkit registration.
