---
type: Checklist
title: Streams
description: Evaluate whether a zero-to-many workflow has truthful production, backpressure, concurrency, lifetime, and consumption semantics.
tags: [effect, effect-v4, stream, callback, sink, queue, backpressure, resource, buffer, retry, ordering]
status: stable
sources:
  - id: consume
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/03_stream/20_consuming-streams.ts
    title: Effect 4.2.1 incremental stream consumption
  - id: stream
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Stream.ts
    title: Effect 4.2.1 callback, buffering, ordering and retry contracts
  - id: worker
    resource: https://github.com/livestorejs/livestore/blob/b7e3d4a777128e8720f1a128b5ee5c41d1c16285/packages/%40livestore/webmesh/src/worker/mod.ts
    title: LiveStore long-lived callback stream at b7e3d4a (Effect 4.1.4)
  - id: queue
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Queue.ts
    title: Effect 4.2.1 blocking and synchronous offers
  - id: tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Stream.test.ts
    title: Effect 4.2.1 sink errors and producer cleanup tests
generated: { by: codex/gpt-6, at: 2026-12-12T13:57:44Z }
---

# Streams

- [ ] Use a stream when callers need incremental consumption, backpressure or
  early termination. Use an Effect for a single result when those concerns do
  not apply.[^consume]
- [ ] Keep subscriptions, cursors and listeners in the stream's scope until
  consumers finish. With `Stream.callback`, successful registration leaves the
  queue open. Signal normal completion explicitly with `Queue.end` when the
  producer is finite.[^stream][^worker]
- [ ] Check delivery at the callback boundary. The default buffer is unbounded.
  When bounding it, handle refused synchronous offers or use an effectful offer
  that can wait for space.[^stream][^queue]
- [ ] Choose overflow behavior and capacity units. `Stream.buffer` counts
  elements and breaks up chunks, while `bufferArray` counts chunks. Dropping
  and sliding strategies can lose data.[^stream]
- [ ] Set concurrency from downstream capacity. Check `mapEffect` ordering with
  and without `unordered`. Concurrent `flatMap` merges inner outputs as they
  arrive.[^stream]
- [ ] Recover failures at their owning stage. Upstream failures bypass sink
  error handlers and can appear as interruption in sink cleanup. Check the
  final stream exit too.[^tests]
- [ ] Scope `Stream.retry` to repeat-safe work. It restarts acquisition and
  resets its schedule after new output, so repeated partial successes can
  exceed an intended total retry limit. Test duplicate and skipped
  elements.[^stream]
- [ ] Bound terminal collection. For large or unbounded inputs use an
  incremental sink, a fold with bounded state or a bounded take. Test empty
  input, slow consumption, failure and early exit, including producer
  cleanup.[^consume][^tests]

[^consume]: [Effect 4.2.1 incremental stream consumption](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/03_stream/20_consuming-streams.ts).
[^stream]: [Effect 4.2.1 callback, buffering, ordering and retry contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Stream.ts).
[^worker]: [LiveStore long-lived callback stream at b7e3d4a (Effect 4.1.4)](https://github.com/livestorejs/livestore/blob/b7e3d4a777128e8720f1a128b5ee5c41d1c16285/packages/%40livestore/webmesh/src/worker/mod.ts).
[^queue]: [Effect 4.2.1 blocking and synchronous offers](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Queue.ts).
[^tests]: [Effect 4.2.1 sink errors and producer cleanup tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Stream.test.ts).
