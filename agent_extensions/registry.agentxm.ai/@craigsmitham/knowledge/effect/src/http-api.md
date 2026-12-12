---
type: Checklist
title: HTTP API
description: Evaluate whether one schema-first HTTP contract governs endpoints, validation, errors, middleware, documentation, and clients.
tags: [effect, effect-v4, httpapi, server, schema, middleware, openapi, http-api, contracts, endpoints, ndjson, sse, redaction]
status: stable
sources:
  - id: effect-httpapi
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/51_http-server/10_basics.ts
    title: Effect 4.2.1 HttpApi basics
  - id: applied-api
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/protocol/src/api.ts
    title: opencode shared API definition at ea5c269 (Effect 4.1.0)
  - id: effect-endpoint
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiEndpoint.ts
    title: Effect 4.2.1 endpoint variants
  - id: effect-httpapi-redaction-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiClient.test.ts
    title: Effect 4.2.1 payload encoding and client span tests
  - id: effect-httpapi-source
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApi.ts
    title: Effect 4.2.1 HttpApi annotation contracts
  - id: effect-httpapi-test
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/51_http-server/20_testing.ts
    title: Effect 4.2.1 typed in-memory API testing
  - id: effect-api-middleware
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiMiddleware.ts
    title: Effect 4.2.1 middleware and Problem Details disclosure
  - id: effect-client-wrap
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiClientError.ts
    title: Effect 4.2.1 Serializable client failures
  - id: effect-httpapi-streams
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiSchema.ts
    title: Effect 4.2.1 streaming payload contracts
  - id: effect-httpapi-stream-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiBuilder.test.ts
    title: Effect 4.2.1 endpoint registration and streaming tests
  - id: effect-router-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpRouter.test.ts
    title: Effect 4.2.1 Path redaction in server spans and logs
  - id: effect-httpapi-client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiClient.ts
    title: Effect 4.2.1 upgrade response contracts
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# HTTP API

- [ ] Share one `HttpApi` definition across handlers, generated clients and
  OpenAPI. Keep platform wiring separate from the contract.[^effect-httpapi][^applied-api]
- [ ] Give each method and path one endpoint. Model variants through query,
  headers, payload and response schemas. If `HttpApiSchema.NoContent` is an
  alternative payload, test both omitted and supplied bodies.[^effect-endpoint][^effect-httpapi-redaction-tests]
- [ ] Check parse options before building handlers. A slot annotation outranks
  `HttpApi.ParseOptions` at any level. For the same annotation, nearer settings
  replace earlier ones. With strict excess-property checks, test real transport
  headers and relax `HeadersParseOptions` where needed.[^effect-httpapi-source]
- [ ] Apply `HttpApi.middleware` after adding the endpoints it must cover.
  Endpoints added later do not inherit it. Test both accepted and rejected
  requests with the declared client middleware.[^effect-httpapi-source][^effect-httpapi-test]
- [ ] Map domain failures to declared HTTP errors. Inspect what request decoding
  and response encoding failures reveal, especially with Problem Details
  `includeDetails` enabled.[^effect-api-middleware]
- [ ] Check which errors cross a serialization boundary. `HttpApiClientError.wrap`
  retains the kind and available status for `HttpClientError` and
  `SchemaError`. Other failures pass through unchanged.[^effect-client-wrap]
- [ ] Bound streaming uploads with `maxBytes` and NDJSON lines with
  `maxElementBytes`. Buffered body limits do not bound these streams.
  Test malformed input (400), oversized input (413) and the effects of
  accepting earlier lines before a later failure.[^effect-httpapi-streams][^effect-httpapi-stream-tests]
- [ ] Test `Redacted` fields and `HttpApi.RedactedNames` for nested queries,
  headers and exact path parameter names. Inspect client errors, spans and
  server logs, including unfiltered error text and `user_agent.original`.
  With `addHttpApi`, a group's own annotation replaces the imported API's
  names.[^effect-httpapi-source][^effect-httpapi-redaction-tests][^effect-router-tests]
- [ ] Test the client against every response variant and failure. Verify
  mid-stream failure handling for SSE and NDJSON. A cleanly truncated NDJSON
  body ending at a line boundary can look complete.[^effect-httpapi-test][^effect-httpapi-streams]
- [ ] For endpoints offering an upgrade, test the ordinary response as well.
  Narrow with `HttpApiClient.isUpgraded` and verify [connection cleanup](sockets.md).[^effect-httpapi-client]

See [HTTP server lifetimes](http-server.md) for body limits, middleware and request
lifetimes. When mounting a bare `HttpApiBuilder.endpoint`, set `redactedParams`
on the route for sensitive path values.[^effect-httpapi-source]

[^effect-httpapi]: [Effect 4.2.1 HttpApi basics](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/51_http-server/10_basics.ts).

[^applied-api]: [opencode shared API definition at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/protocol/src/api.ts).

[^effect-endpoint]: [Effect 4.2.1 endpoint variants](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiEndpoint.ts).

[^effect-httpapi-redaction-tests]: [Effect 4.2.1 payload encoding and client span tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiClient.test.ts).

[^effect-httpapi-source]: [Effect 4.2.1 HttpApi annotation contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApi.ts).

[^effect-httpapi-test]: [Effect 4.2.1 typed in-memory API testing](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/51_http-server/20_testing.ts).

[^effect-api-middleware]: [Effect 4.2.1 middleware and Problem Details disclosure](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiMiddleware.ts).

[^effect-client-wrap]: [Effect 4.2.1 Serializable client failures](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiClientError.ts).

[^effect-httpapi-streams]: [Effect 4.2.1 streaming payload contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiSchema.ts).

[^effect-httpapi-stream-tests]: [Effect 4.2.1 endpoint registration and streaming tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiBuilder.test.ts).

[^effect-router-tests]: [Effect 4.2.1 Path redaction in server spans and logs](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpRouter.test.ts).

[^effect-httpapi-client]: [Effect 4.2.1 upgrade response contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiClient.ts).
