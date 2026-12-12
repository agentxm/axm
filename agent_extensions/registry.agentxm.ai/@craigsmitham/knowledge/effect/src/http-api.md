---
type: Checklist
title: HTTP API
description: Evaluate whether one schema-first HTTP contract governs endpoints, validation, errors, middleware, documentation, and clients.
tags: [effect, effect-v4, httpapi, server, schema, middleware, openapi]
status: stable
sources:
  - id: effect-httpapi
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/51_http-server/10_basics.ts
    title: Effect 4.1.0 HttpApi basics
  - id: effect-httpapi-source
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApi.ts
    title: Effect 4.2.1 HttpApi annotation contracts
  - id: effect-httpapi-redaction-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiClient.test.ts
    title: Effect 4.2.1 API span redaction tests
  - id: effect-http-body-limit-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/test/http/HttpServerRequest.body.test.ts
    title: Effect 4.1.4 buffered request body limit tests
  - id: effect-httpapi-parse-options
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApi.ts
    title: Effect 4.2.1 HttpApi parse options
  - id: effect-bodyless-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/test/http/HttpServerResponse.test.ts
    title: Effect 4.1.0 bodyless Web response tests
  - id: effect-httprouter-serve
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpRouter.ts
    title: Effect 4.2.1 HttpRouter.serve layer isolation
  - id: effect-http-middleware
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http/HttpMiddleware.ts
    title: Effect 4.1.0 trusted proxy middleware
  - id: effect-httpapi-streams
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http-api/HttpApiSchema.ts
    title: Effect 4.1.0 streaming payload contracts
  - id: effect-httpapi-stream-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/test/httpapi/HttpApiBuilder.test.ts
    title: Effect 4.1.0 streaming upload regression tests
  - id: effect-httpapi-client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http-api/HttpApiClient.ts
    title: Effect 4.1.0 upgrade response contracts
  - id: effect-client-wrap
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiClientError.ts
    title: Effect 4.2.1 Serializable client failures
  - id: effect-router-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpRouter.test.ts
    title: Effect 4.2.1 Path redaction in server spans and logs
generated: { by: codex/gpt-6, at: 2026-12-12T03:22:44Z }
---

# HTTP API

- [ ] Define one shareable `HttpApi` contract separately from server
  implementations and platform wiring; derive OpenAPI and typed clients from
  that definition so changes remain checked end to end.
- [ ] Give path, query, headers, request bodies, successful responses, and
  expected error responses explicit schemas.
- [ ] Set codec parse options such as excess-property policy once with
  `HttpApi.ParseOptions` or a per-slot annotation at the API, group, or
  endpoint; a slot annotation outranks `ParseOptions` at any level, a nearer
  level replaces rather than merges, and strict policy rejects transport
  headers unless `HeadersParseOptions` relaxes it.[^effect-httpapi-parse-options]
- [ ] Keep domain decisions in handlers or services and transport-wide concerns
  in middleware; apply forwarded metadata only through an explicit
  `HttpMiddleware.xForwardedHeaders({ trustedProxies })` policy, tested against
  untrusted peers and spoofed chains.[^effect-http-middleware]
- [ ] Translate domain failures into declared HTTP errors without exposing
  defects or internal details. For serializable client failures,
  `HttpApiClientError.wrap` retains the kind and available status for
  transport and decoding errors. Check all other errors separately because
  they pass through unchanged.[^effect-client-wrap]
- [ ] Declare streaming schemas, bound body reads, and verify cancellation. Test
  `HttpIncomingMessage.MaxBodySize` on buffered request reads in the deployed
  adapter; for NDJSON uploads set total and per-element byte limits and
  distinguish malformed input (400) from oversized input
  (413).[^effect-http-body-limit-tests][^effect-httpapi-streams][^effect-httpapi-stream-tests]
- [ ] Test schema-backed `Redacted` fields and explicit `HttpApi.RedactedNames`
  for nested queries, headers, and exact path parameter names. Inspect client
  errors, spans on both sides, and server request logs. With `addHttpApi`, a
  group's own annotation replaces the imported API's names. Check error text and
  `user_agent.original`
  separately.[^effect-httpapi-source][^effect-httpapi-redaction-tests][^effect-router-tests]
- [ ] Keep unstable HTTP wiring at the edge. Verify `HttpRouter.serve` and
  `toHttpEffect` isolate routes and middleware. Provide shared services outside
  the private app. When mounting a bare `HttpApiBuilder.endpoint`, set
  `redactedParams` on its route.[^effect-httprouter-serve]
- [ ] Verify responses whose status forbids a body omit it and release unused
  body resources, including statuses 204, 205, and 304.[^effect-bodyless-tests]
- [ ] Test schema rejection, each declared response and error, middleware
  behavior, generated-client compatibility, and handler interruption. For
  endpoints allowing ordinary and upgraded responses, test both, narrow with
  `HttpApiClient.isUpgraded`, and verify connection cleanup.[^effect-httpapi-client]

## Resources

- [Serializable client failures](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApiClientError.ts)
- [Path redaction in server spans and logs](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpRouter.test.ts)
- [API span redaction, annotation composition, and disclosure limits](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApi.ts)
- [Buffered body limits in Bun, Deno, and client-request adapters](https://github.com/Effect-TS/effect/commit/088510fc334364ffc46c6c7b21bc950b31b73cd1)
- [Optional Problem Details middleware and disclosure settings](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http-api/HttpApiMiddleware.ts)

- [Optional Problem Details error contracts (application chooses the representation)](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http-api/HttpApiError.ts)

- [HttpApi basics](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/51_http-server/10_basics.ts)
- [HttpApi source](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApi.ts)
- [HttpApi test support](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/51_http-server/20_testing.ts)
- [HttpApi parse options](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http-api/HttpApi.ts)
- [Bodyless Web response tests](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/test/http/HttpServerResponse.test.ts)
- [HttpRouter.serve layer isolation](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpRouter.ts)

[^effect-httpapi-source]: Effect HttpApi annotation contracts.
[^effect-httpapi-redaction-tests]: Effect API span redaction tests.
[^effect-http-body-limit-tests]: Effect buffered request body limit tests.
[^effect-httpapi-parse-options]: Effect HttpApi parse options.
[^effect-bodyless-tests]: Effect bodyless Web response tests.
[^effect-httprouter-serve]: Effect HttpRouter.serve layer isolation.

[^effect-http-middleware]: [Effect trusted proxy middleware](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http/HttpMiddleware.ts).

[^effect-httpapi-streams]: [Effect streaming payload contracts](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http-api/HttpApiSchema.ts).

[^effect-httpapi-stream-tests]: [Effect streaming upload regression tests](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/test/httpapi/HttpApiBuilder.test.ts).

[^effect-httpapi-client]: [Effect upgrade response contracts](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http-api/HttpApiClient.ts).

[^effect-client-wrap]: Effect 4.2.1 Serializable client failures.

[^effect-router-tests]: Effect 4.2.1 Path redaction in server spans and logs.
