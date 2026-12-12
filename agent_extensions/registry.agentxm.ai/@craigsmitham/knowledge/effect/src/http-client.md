---
type: Checklist
title: HTTP client
description: Evaluate whether outbound HTTP has an injectable client, complete policy, typed failure distinctions, schema decoding, and safe retry.
tags: [effect, effect-v4, http-client, schema, retry, timeout, testing, redirects, cookies, rate-limiting, circuit-breaker, fetch]
status: stable
sources:
  - id: effect-http-client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/50_http-client/10_basics.ts
    title: Effect 4.2.1 HttpClient basics
  - id: effect-http-errors
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClientError.ts
    title: Effect 4.2.1 HttpClientError source
  - id: applied-recorder
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/http-recorder/src/http/recorder.ts
    title: opencode HTTP recorder at ea5c269 (Effect 4.1.0)
  - id: effect-http-client-source
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClient.ts
    title: Effect 4.2.1 HTTP client policies and their order
  - id: effect-http-timeout-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpClient.test.ts
    title: Effect 4.2.1 HTTP retries, redirects, timeouts and cancellation
  - id: effect-cookies
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/Cookies.ts
    title: Effect 4.2.1 Cookie storage and identity
  - id: effect-fetch-streams
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/FetchHttpClient.test.ts
    title: Effect 4.2.1 streaming upload fallback tests
  - id: effect-url-params
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/UrlParams.ts
    title: Effect 4.2.1 query redaction contract
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# HTTP client

- [ ] Obtain `HttpClient` from the environment. Apply shared URL, authentication,
  media and tracing policy once. Expose domain operations when callers should
  be independent of HTTP.[^effect-http-client]
- [ ] Check status before decoding a success body. Use `HttpClient.filterStatusOk`
  if every non-2xx response should fail. Keep transport, URL, encoding, status,
  schema and domain failures distinguishable.[^effect-http-client][^effect-http-errors]
- [ ] Validate response bodies at the boundary, for example with
  `HttpClientResponse.schemaBodyJson`. Exercise request construction,
  malformed bodies and cancellation with a substitute client.[^effect-http-client][^applied-recorder]
- [ ] Retry only repeat-safe requests with replayable bodies. Bound attempts,
  delays and total time. With `retryTransient`, use
  `Schedule.while(HttpClient.retryAfterAtMost(max))` to decline excessive
  server delays.[^effect-http-client-source]
- [ ] Check how retry policies compose. `withRateLimiter` retries 429 without
  limit unless `times` is set. Place `withCircuitBreaker` outside retries to
  count one final outcome per call. Check which requests share its key.[^effect-http-client-source][^effect-http-timeout-tests]
- [ ] Verify redirects on the deployed runtime. With `FetchHttpClient`,
  `HttpClient.followRedirects` needs `FetchHttpClient.RequestInit` with
  `redirect: "manual"`. Browser manual redirects hide `Location`. Check
  credential and baggage handling across origins.[^effect-http-client-source][^effect-http-timeout-tests]
- [ ] Scope the `Ref<ReadonlyArray<Cookies.Cookie>>` used by `withCookiesRef`
  to callers that should share cookies. Verify host, path and scheme on each
  hop. Match name, domain and path when replacing or expiring a cookie.[^effect-cookies][^effect-http-client-source]
- [ ] Test streaming uploads on the deployed runtime. Unsupported Fetch
  streaming fails with `EncodeError`. Set `FetchHttpClient.StreamBodyFallback`
  to `"buffer"` only for a bounded body within the memory budget.[^effect-fetch-streams]
- [ ] Apply `HttpClient.timeout` before retries for a per-attempt budget or
  after them for a total budget. Time body reads outside that client
  separately. Before headers, interruption aborts the transport. After
  headers, `withScope` leaves cleanup to scope closure.[^effect-http-client-source][^effect-http-timeout-tests]
- [ ] Inspect logs, spans, errors and fixtures for sensitive fields. A custom
  `UrlParams.CurrentRedactedNames` replaces the defaults. Safe error rendering
  leaves the raw request and response accessible.[^effect-url-params][^effect-http-errors][^applied-recorder]

[^effect-http-client]: [Effect 4.2.1 HttpClient basics](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/50_http-client/10_basics.ts).

[^effect-http-errors]: [Effect 4.2.1 HttpClientError source](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClientError.ts).

[^applied-recorder]: [opencode HTTP recorder at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/http-recorder/src/http/recorder.ts).

[^effect-http-client-source]: [Effect 4.2.1 HTTP client policies and their order](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClient.ts).

[^effect-http-timeout-tests]: [Effect 4.2.1 HTTP retries, redirects, timeouts and cancellation](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpClient.test.ts).

[^effect-cookies]: [Effect 4.2.1 Cookie storage and identity](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/Cookies.ts).

[^effect-fetch-streams]: [Effect 4.2.1 streaming upload fallback tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/FetchHttpClient.test.ts).

[^effect-url-params]: [Effect 4.2.1 query redaction contract](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/UrlParams.ts).
