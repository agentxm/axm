---
type: Checklist
title: Observability
description: Evaluate whether logs, traces, and metrics answer operational questions with coherent context, bounded cardinality, and safe lifecycle.
tags: [effect, effect-v4, logging, tracing, metrics, opentelemetry, telemetry]
status: stable
sources:
  - id: effect-logging
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/08_observability/10_logging.ts
    title: Effect 4.1.0 logging guide
  - id: effect-otlp
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/08_observability/20_otlp-tracing.ts
    title: Effect 4.1.0 OTLP tracing guide
  - id: applied-effect-local
    resource: https://github.com/lucas-barake/effect-local/blob/05e9e2515eef548c97c0480c80aa2494e21740b1/packages/local-rpc/src/SyncClient.ts
    title: effect-local operation spans at 05e9e25
  - id: effect-telemetry-changes
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/CHANGELOG.md#402
    title: Effect 4.1.0 telemetry migration changes
  - id: effect-telemetry-413
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/CHANGELOG.md#413
    title: Effect 4.1.3 span status and metric unit changes
  - id: effect-telemetry-412
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/CHANGELOG.md#412
    title: Effect 4.1.2 SQL transaction tracing changes
  - id: effect-unhandled
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/References.ts
    title: Effect 4.1.0 unhandled-error logging policy
  - id: effect-span
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiClient.test.ts
    title: Effect 4.2.1 Client endpoint span names
  - id: effect-wait
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Semaphore.ts
    title: Effect 4.2.1 Traced permit acquisition
  - id: effect-export
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/observability/Otlp.ts
    title: Effect 4.2.1 OTLP sampling and queue configuration
  - id: effect-queue
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/observability/OtlpExporter.test.ts
    title: Effect 4.2.1 Export failure and shutdown tests
generated: { by: codex/gpt-6, at: 2026-12-12T03:23:31Z }
---

# Observability

- [ ] Define the operational question each log, span, or metric answers before
  adding the signal.
- [ ] Use Effect logging and annotations in Effect code so levels, context,
  causes, and configured loggers remain coherent.
- [ ] Carry stable correlation fields through the Effect context instead of
  rebuilding inconsistent message strings at each call site.
- [ ] Keep span names stable and attributes bounded. Check `HttpApiClient`
  method-and-template names and `url.template` against dashboards. Measure
  permit wait separately from work with
  `Semaphore.withPermitsTraced`.[^effect-span][^effect-wait]
- [ ] Metric labels exclude unbounded or high-cardinality values.
- [ ] Record an expected failure or cause at the boundary responsible for it,
  avoiding duplicate error logs at every layer. Verify the configured
  `References.UnhandledLogLevel` preserves intended visibility of unobserved
  resource-release failures; `undefined` suppresses that logging.[^effect-unhandled]
- [ ] Redact credentials, tokens, personal data, request bodies, query
  parameters, and other sensitive values before telemetry leaves the process.
  For schema-defined HTTP endpoints, check the annotation coverage and limits
  in [HTTP API](http-api.md).
- [ ] Scope exporters and their shutdown flush. Verify OTLP sampling, bound
  pending exports with `maxQueueSize`, and account for lost telemetry through
  `onDrop`. Exercise collector failure and recovery under
  load.[^effect-export][^effect-queue]
- [ ] Verify dashboards, alerts, and telemetry tests against emitted signal
  names, attributes, metric shapes, redaction, and interruption status after
  upgrades, including default span status and inferred metric units; include
  exporter finalization with a controlled
  backend.[^effect-telemetry-changes][^effect-telemetry-413][^effect-telemetry-412]

## Resources

- [Client endpoint span names](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/httpapi/HttpApiClient.test.ts)
- [Traced permit acquisition](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Semaphore.ts)
- [OTLP sampling and queue configuration](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/observability/Otlp.ts)
- [Export failure and shutdown tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/observability/OtlpExporter.test.ts)
- [4.1.3 telemetry migration](https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/CHANGELOG.md#413) — successful spans default to Unset; unspecified metric units can remove the Prometheus `_ratio` suffix.
- [4.1.2 SQL tracing migration](https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/CHANGELOG.md#412) — transaction control statements become child spans, replacing transaction events.
- [Logging guide](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/08_observability/10_logging.ts)
- [OTLP tracing guide](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/08_observability/20_otlp-tracing.ts)
- [Applied operation spans in effect-local](https://github.com/lucas-barake/effect-local/blob/05e9e2515eef548c97c0480c80aa2494e21740b1/packages/local-rpc/src/SyncClient.ts)

[^effect-telemetry-changes]: [Effect telemetry migration changes](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/CHANGELOG.md#402).

[^effect-telemetry-413]: Effect span status and metric unit changes.
[^effect-telemetry-412]: Effect SQL transaction tracing changes.

[^effect-unhandled]: [Effect unhandled-error logging policy](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/References.ts).

[^effect-span]: Effect 4.2.1 Client endpoint span names.

[^effect-wait]: Effect 4.2.1 Traced permit acquisition.

[^effect-export]: Effect 4.2.1 OTLP sampling and queue configuration.

[^effect-queue]: Effect 4.2.1 Export failure and shutdown tests.
