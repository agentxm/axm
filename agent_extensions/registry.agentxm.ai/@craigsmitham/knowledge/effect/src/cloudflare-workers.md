---
type: Checklist
title: Cloudflare Workers
description: Evaluate whether Effect services, scopes, background work, bindings, and state align with the Workers request and isolate model.
tags: [effect, effect-v4, cloudflare, workers, waituntil, bindings, serverless, isolate, streaming, durable-objects, d1]
status: stable
sources:
  - id: cloudflare-bindings
    resource: https://developers.cloudflare.com/workers/runtime-apis/bindings/
    title: Cloudflare Workers bindings
  - id: applied-bridge
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Workers/WorkerBridge.ts
    title: Alchemy event scopes and telemetry at 7a86cce (Effect 4.2.0)
  - id: effect-web
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpEffect.ts
    title: Effect 4.2.1 Web handlers and stream ownership
  - id: applied-http
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Workers/Workerd/HttpServer.ts
    title: Alchemy response lifetime at 7a86cce (Effect 4.2.0)
  - id: effect-router
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpRouter.ts
    title: Effect 4.2.1 route interruption and Web handler lifetime
  - id: cloudflare-context
    resource: https://developers.cloudflare.com/workers/runtime-apis/context/
    title: Cloudflare Workers execution context
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# Cloudflare Workers

- [ ] Adapt bindings into typed services or configuration at the Worker edge.
  Keep request-specific values out of shared layers.[^cloudflare-bindings][^applied-bridge]
- [ ] Check cold and reused isolates. Durable state must survive a restart.
  Rebuild cached clients when their bindings change because Cloudflare can
  reuse an isolate across a bindings-only deployment.[^cloudflare-bindings]
- [ ] Give each request its own scope. Keep resources used by streamed bodies
  alive through completion or cancellation, including when the handler has
  already returned a `Response`.[^effect-web][^applied-http]
- [ ] Test client disconnects with the deployed request signal settings.
  A plain `HttpEffect.toWebHandler` runs the effect uninterruptibly by
  default. `HttpRouter` makes route handlers interruptible by default.[^effect-web][^effect-router]
- [ ] Attach bounded post-response work to `ctx.waitUntil` and observe failures.
  For each HTTP request, all such calls share up to 30 seconds after the
  response is sent or the client disconnects. The runtime cancels unfinished
  work.[^cloudflare-context]
- [ ] Verify that each promise passed to `waitUntil` can finish with its
  dependencies intact. A child fiber can still be interrupted when its
  parent exits or its scope closes.[^applied-bridge]
- [ ] Await a durable handoff before responding when work is delivery-critical
  or might outlast the allowance. Test the failure of the handoff itself.[^cloudflare-context]
- [ ] Distinguish Worker and Durable Object lifetimes. Pending I/O already
  keeps a Durable Object active during normal request handling. Check the
  binding's [SQL transaction support](sql.md) separately.[^cloudflare-context]
- [ ] Match Web handler disposal to its layer lifetime. Flush request telemetry
  while the event can still run finalizers. Exercise concurrent requests and
  cleanup in a Workers runtime.[^effect-router][^applied-bridge]

See [MCP servers](mcp-servers.md) for request-scoped HTTP transport.

[^cloudflare-bindings]: [Cloudflare Workers bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/).

[^applied-bridge]: [Alchemy event scopes and telemetry at 7a86cce (Effect 4.2.0)](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Workers/WorkerBridge.ts).

[^effect-web]: [Effect 4.2.1 Web handlers and stream ownership](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpEffect.ts).

[^applied-http]: [Alchemy response lifetime at 7a86cce (Effect 4.2.0)](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Workers/Workerd/HttpServer.ts).

[^effect-router]: [Effect 4.2.1 route interruption and Web handler lifetime](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpRouter.ts).

[^cloudflare-context]: [Cloudflare Workers execution context](https://developers.cloudflare.com/workers/runtime-apis/context/).
