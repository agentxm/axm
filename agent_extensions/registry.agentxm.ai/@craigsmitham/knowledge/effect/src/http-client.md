---
type: Checklist
title: HTTP client
description: Evaluate whether outbound HTTP has an injectable client, complete policy, typed failure distinctions, schema decoding, and safe retry.
tags: [effect, effect-v4, http-client, schema, retry, timeout, testing]
status: stable
sources:
  - id: effect-http-client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/50_http-client/10_basics.ts
    title: Effect 4.1.0 HttpClient basics
  - id: effect-http-errors
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http/HttpClientError.ts
    title: Effect 4.1.0 HttpClientError source
  - id: applied-recorder
    resource: https://github.com/anomalyco/opencode/blob/432d870b02683d2e40e895ddc70d437189b25276/packages/http-recorder/src/http/recorder.ts
    title: opencode HTTP recorder service decoration, Effect 4.0.1, at 432d870
  - id: effect-http-client-source
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClient.ts
    title: Effect 4.2.1 HTTP timeout, retry, redirect, and scope contracts
  - id: effect-http-timeout-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpClient.test.ts
    title: Effect 4.2.1 timeout and request cancellation tests
  - id: effect-url-params
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http/UrlParams.ts
    title: Effect 4.1.0 query redaction contract
  - id: effect-fetch-streams
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/test/http/FetchHttpClient.test.ts
    title: Effect 4.1.0 streaming upload fallback tests
  - id: effect-cookies
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/Cookies.ts
    title: Effect 4.2.1 Cookie storage and identity
generated: { by: codex/gpt-6, at: 2026-12-12T03:22:44Z }
---

# HTTP client

- [ ] Obtain `HttpClient` from the environment and expose remote capabilities
  through a domain service when callers should not depend on HTTP details.
- [ ] Apply shared URL, authentication, media, and tracing policy once. Seed
  `withCookiesRef` with origin-aware cookies in a
  `Ref<ReadonlyArray<Cookies.Cookie>>`. Verify host, path, and scheme on
  transmission. Match name, domain, and path when replacing or expiring a
  cookie.[^effect-http-client-source][^effect-cookies]
- [ ] Keep transport, URL or request encoding, non-success status, response
  decoding, and domain rejection distinguishable long enough to act correctly.
- [ ] Decode response bodies with schemas at the integration boundary rather
  than casting parsed JSON.
- [ ] Retry only repeat-safe requests on transient failures with bounded
  attempts and an explicit status policy. With `retryTransient`, use
  `Schedule.while(HttpClient.retryAfterAtMost(max))` to decline excessive server
  delays. Bound schedule delays and total time
  separately.[^effect-http-client-source]
- [ ] Choose redirect ownership deliberately; `HttpClient.followRedirects`
  with `FetchHttpClient` requires `FetchHttpClient.RequestInit` with
  `redirect: "manual"`.[^effect-http-client-source]
- [ ] Verify streaming uploads on the deployed runtime. Unsupported
  `FetchHttpClient` streaming fails with `EncodeError`; opt into
  `FetchHttpClient.StreamBodyFallback` set to `"buffer"` only with a bounded
  body and an acceptable memory budget.[^effect-fetch-streams]
- [ ] Give response acquisition and body consumption explicit time budgets.
  With `HttpClient.timeout`, choose a per-attempt or whole-retry budget by
  composition order; body reads after the timed client returns need a separate
  limit. Verify interruption aborts transport before headers; with `withScope`,
  post-header timeouts leave transport cleanup to scope
  closure.[^effect-http-client-source][^effect-http-timeout-tests]
- [ ] Redact authorization, cookies, sensitive query values, and payload fields
  from errors, logs, spans, and recorded fixtures; a custom
  `UrlParams.CurrentRedactedNames` list replaces the defaults. Safe error
  serialization does not redact the raw `request` and `response` properties
  when accessed directly.[^effect-url-params][^effect-http-errors]
- [ ] Test with a substituted `HttpClient`, covering request construction,
  status handling, malformed bodies, retry exhaustion, timeout, and
  cancellation.[^applied-recorder]

## Resources

- [Cookie storage and identity](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/Cookies.ts)
- [Client timeout, retry ordering, and body-read limits](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClient.ts)
- [Timeout and request cancellation tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/http/HttpClient.test.ts)
- [HttpClient basics](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/50_http-client/10_basics.ts)
- [HttpClientError source](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http/HttpClientError.ts)
- [Applied client decoration in opencode HTTP recorder (Effect 4.0.1)](https://github.com/anomalyco/opencode/blob/432d870b02683d2e40e895ddc70d437189b25276/packages/http-recorder/src/http/recorder.ts)

[^effect-http-client-source]: Effect HTTP timeout, retry, redirect, and scope contracts.

[^effect-http-timeout-tests]: Effect timeout and request cancellation tests.

[^effect-url-params]: [Effect query redaction contract](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/http/UrlParams.ts).

[^applied-recorder]: opencode HTTP recorder decoration of the injectable HttpClient service.

[^effect-fetch-streams]: [Effect streaming upload fallback tests](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/test/http/FetchHttpClient.test.ts).

[^effect-http-errors]: Effect HTTP error serialization and raw request/response access.

[^effect-cookies]: Effect 4.2.1 Cookie storage and identity.
