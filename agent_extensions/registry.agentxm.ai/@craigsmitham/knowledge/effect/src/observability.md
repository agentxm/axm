---
type: Checklist
title: Observability
description: Evaluate whether logs, traces, and metrics answer operational questions with coherent context, bounded cardinality, and safe lifecycle.
tags: [effect, effect-v4, logging, tracing, metrics, span, opentelemetry, otlp, telemetry, sampling, cardinality, exporter]
status: stable
sources:
  - id: logging
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/08_observability/10_logging.ts
    title: Effect 4.2.1 logger configuration
  - id: context
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts
    title: Effect 4.2.1 log annotations and span lifetimes
  - id: operation
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/supporting/registry-client/src/request-policy.ts
    title: AXM request, attempt and retry spans at 3ba5726 (Effect 4.2.1)
  - id: client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiClient.test.ts
    title: Effect 4.2.1 endpoint span names
  - id: wait
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Semaphore.ts
    title: Effect 4.2.1 permit wait spans
  - id: metric
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Metric.ts
    title: Effect 4.2.1 metric identity and attributes
  - id: level
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/References.ts
    title: Effect 4.2.1 unhandled error levels
  - id: cleanup
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/RcMap.test.ts
    title: Effect 4.2.1 idle release defect reporting
  - id: otlp
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/observability/Otlp.ts
    title: Effect 4.2.1 OTLP exporter settings
  - id: export
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/observability/OtlpExporter.test.ts
    title: Effect 4.2.1 export pressure and shutdown tests
  - id: tracer
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/observability/OtlpTracer.ts
    title: Effect 4.2.1 OTLP span status and interruption
  - id: units
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/CHANGELOG.md#413
    title: Effect 4.2.1 span status and metric unit migration
  - id: sql
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/CHANGELOG.md#412
    title: Effect 4.2.1 SQL tracing migration
generated: { by: codex/gpt-6, at: 2026-12-12T13:57:45Z }
---

# Observability

- [ ] Name the operational question each signal answers. Use Effect loggers,
  levels and annotations so correlation fields travel with the operation and
  filtering works consistently.[^logging][^context]
- [ ] Check span parentage and completion across success, failure and
  interruption. `Effect.withSpan` manages a span around work. A manual
  `Effect.makeSpan` neither installs the span as current nor ends it
  automatically.[^context][^operation]
- [ ] Keep span names stable. For unstable `HttpApiClient`, check the method
  and route template in the default name and the `url.template` attribute.
  Measure contention separately with `Semaphore.withPermitsTraced`, which
  creates a wait span only when acquisition queues.[^client][^wait]
- [ ] Keep metric names and attribute combinations bounded. Each distinct
  combination can create another time series. Move per-request identifiers to
  logs or traces.[^metric]
- [ ] Report failures at the responsible boundary without duplicate logs.
  Verify unhandled cleanup defects remain visible. Setting
  `References.UnhandledLogLevel` to `undefined` suppresses those
  reports.[^level][^cleanup]
- [ ] Redact secrets and personal data before export. Check [HTTP redaction
  coverage](http-api.md) in the emitted telemetry, including error messages,
  bodies and query parameters.
- [ ] With Effect's unstable OTLP exporter, check trace sampling and metric
  intervals. `maxQueueSize` bounds pending spans and logs. Limit in-flight
  requests with `concurrency` and monitor drops with `onDrop`.[^otlp]
- [ ] Exercise collector failure, recovery and shutdown under load. Scope the
  exporter, test a final flush and account for what can be lost when
  `shutdownTimeout` expires.[^export]
- [ ] Recheck dashboards and alerts after upgrades. Successful OTLP spans
  default to Unset. Interruption alone sets `effect.fiber.interrupted`. Check
  metric units, the Prometheus `_ratio` suffix and SQL transaction child
  spans.[^tracer][^units][^sql]

[^logging]: [Effect 4.2.1 logger configuration](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/08_observability/10_logging.ts).
[^context]: [Effect 4.2.1 log annotations and span lifetimes](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts).
[^operation]: [AXM request, attempt and retry spans at 3ba5726 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/supporting/registry-client/src/request-policy.ts).
[^client]: [Effect 4.2.1 endpoint span names](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiClient.test.ts).
[^wait]: [Effect 4.2.1 permit wait spans](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Semaphore.ts).
[^metric]: [Effect 4.2.1 metric identity and attributes](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Metric.ts).
[^level]: [Effect 4.2.1 unhandled error levels](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/References.ts).
[^cleanup]: [Effect 4.2.1 idle release defect reporting](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/RcMap.test.ts).
[^otlp]: [Effect 4.2.1 OTLP exporter settings](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/observability/Otlp.ts).
[^export]: [Effect 4.2.1 export pressure and shutdown tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/observability/OtlpExporter.test.ts).
[^tracer]: [Effect 4.2.1 OTLP span status and interruption](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/observability/OtlpTracer.ts).
[^units]: [Effect 4.2.1 span status and metric unit migration](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/CHANGELOG.md#413).
[^sql]: [Effect 4.2.1 SQL tracing migration](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/CHANGELOG.md#412).
