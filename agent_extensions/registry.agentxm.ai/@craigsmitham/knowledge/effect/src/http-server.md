---
type: Checklist
title: HTTP server lifetimes
description: Check router isolation, response middleware, body limits, and request cleanup on disconnect or shutdown.
tags: [effect, effect-v4, http, httprouter, middleware, multipart, maxbodysize, streaming, shutdown]
status: stable
sources:
  - id: router
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpRouter.ts
    title: Effect 4.2.1 server construction and middleware order
  - id: embedding
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/server/src/fetch.ts
    title: opencode embedded handler lifecycle
  - id: proxy
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpMiddleware.ts
    title: Effect 4.2.1 trusted proxy handling
  - id: size
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpServerRequest.body.test.ts
    title: Effect 4.2.1 request size limits
  - id: multipart
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/Multipart.test.ts
    title: Effect 4.2.1 multipart limits and failures
  - id: request
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpEffect.test.ts
    title: Effect 4.2.1 handler interruption and streamed request scopes
  - id: routes
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpRouter.test.ts
    title: Effect 4.2.1 router isolation and disposal
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# HTTP server lifetimes

`effect/http` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Check which routes and layers are private to each `HttpRouter.serve` or
  `toHttpEffect` build. Provide services meant to be shared outside those builds and
  test two routers together.[^router][^routes]
- [ ] Give embedded handlers an application owner. An aborted first request must
  leave subsequent calls usable. Release the handler’s layer when the owner shuts
  down.[^embedding][^routes]
- [ ] For `HttpRouter.toWebHandler`, await `ready()` before reporting readiness and
  test rejection on a failed layer build.[^router]
- [ ] Place response transformations in `HttpRouter.middleware`. The outer server
  middleware wraps sending, so changing its returned response can be too late to
  affect the client.[^router]
- [ ] When using `HttpMiddleware.xForwardedHeaders`, configure the trusted proxies
  and test direct requests as well as forwarded traffic. Keep the transport peer
  distinct from the resolved client.[^proxy]
- [ ] Check `HttpIncomingMessage.MaxBodySize` on the deployed adapter’s buffered
  reads with missing and understated lengths. Bound streamed input at its consumption
  point.[^size]
- [ ] Exercise multipart limits within a file and across the whole body. Propagate a
  truncated upload or upstream failure and clean up partially stored
  files.[^multipart]
- [ ] Keep resources live while a response stream uses them. Drain one body and
  cancel another. For HEAD and 204, 205 or 304 responses the Web adapter can close
  the scope without starting the stream.[^request]

Use [HTTP API](http-api.md) for contracts. To exercise cleanup, pair
[Resource safety](resource-safety.md) with [Testing](testing.md).

[^router]: [Effect 4.2.1 server construction and middleware order](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpRouter.ts).

[^embedding]: [opencode embedded handler lifecycle](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/server/src/fetch.ts).

[^proxy]: [Effect 4.2.1 trusted proxy handling](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpMiddleware.ts).

[^size]: [Effect 4.2.1 request size limits](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpServerRequest.body.test.ts).

[^multipart]: [Effect 4.2.1 multipart limits and failures](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/Multipart.test.ts).

[^request]: [Effect 4.2.1 handler interruption and streamed request scopes](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpEffect.test.ts).

[^routes]: [Effect 4.2.1 router isolation and disposal](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpRouter.test.ts).
