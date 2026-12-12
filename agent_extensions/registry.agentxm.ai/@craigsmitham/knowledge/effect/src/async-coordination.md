---
type: Checklist
title: Async coordination
description: Evaluate whether the coordination primitive matches the state, signaling, backpressure, exclusivity, and atomicity required.
tags: [effect, effect-v4, deferred, latch, queue, pubsub, ref, synchronizedref, semaphore, txref, stm, shared-memory, shutdown]
status: stable
sources:
  - id: deferred
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Deferred.ts
    title: Effect 4.2.1 one-shot coordination
  - id: latch
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Latch.ts
    title: Effect 4.2.1 reusable gates
  - id: queue
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Queue.ts
    title: Effect 4.2.1 queue offers and termination
  - id: pubsub
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PubSub.ts
    title: Effect 4.2.1 broadcast and replay
  - id: semaphore
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Semaphore.ts
    title: Effect 4.2.1 scoped permit acquisition
  - id: ref
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Ref.ts
    title: Effect 4.2.1 atomic updates
  - id: synchronized
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/SynchronizedRef.ts
    title: Effect 4.2.1 serialized updates
  - id: tx
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/TxRef.ts
    title: Effect 4.2.1 transaction journal and retries
  - id: mutex
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/test/effect/keyed-mutex.test.ts
    title: opencode keyed mutex tests at ea5c269 (Effect 4.1.0)
  - id: shared
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workers/SharedMemory.ts
    title: Effect 4.2.1 shared array constraints
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:13Z }
---

# Async coordination

- [ ] Use a `Deferred` for a one-shot result or a `Latch` for a gate that can
  reopen. Arrange for failure and cancellation to release waiters
  too.[^deferred][^latch]
- [ ] Choose a `Queue` when consumers compete for work or `PubSub` to broadcast
  to subscribers. Scope subscriptions and decide whether late subscribers need
  replay.[^queue][^pubsub]
- [ ] Set capacity and overflow policy from the cost of waiting or losing data.
  Test slow consumers. A synchronous offer cannot wait for space, so check its
  return value when delivery matters.[^queue]
- [ ] Distinguish graceful completion from immediate shutdown. `Queue.end` lets
  consumers drain buffered values before `Cause.Done`. `Queue.shutdown`
  discards buffered values. Verify how consumers observe producer
  failure.[^queue]
- [ ] Use `Semaphore.takeScoped` for a scope-long lease or `withPermits` for
  one effect. Avoid an interruption gap between taking permits and registering
  release.[^semaphore]
- [ ] Make a pure state transition atomic with `Ref.modify` or `Ref.update`.
  For a serialized effectful update, consider `SynchronizedRef`. Separate reads
  and writes can lose a concurrent update.[^ref][^synchronized]
- [ ] For atomic changes across transactional values, group the `Tx*`
  operations inside one `Effect.tx`. Keep irreversible effects outside the
  transaction because conflicts can rerun its body.[^tx]
- [ ] Test contention, interrupted waits, shutdown and cleanup with explicit
  readiness signals. For locks by key, verify that a waiting caller blocks only
  on the intended key.[^mutex]
- [ ] For worker payloads, choose between copying, transferring and sharing.
  Unstable `SharedMemory` requires same-process threads. Check availability and
  prevent conflicting writes with separate ranges or atomic
  operations.[^shared]

For work that must survive a restart, see [Persisted queues](persisted-queues.md).

[^deferred]: [Effect 4.2.1 one-shot coordination](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Deferred.ts).
[^latch]: [Effect 4.2.1 reusable gates](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Latch.ts).
[^queue]: [Effect 4.2.1 queue offers and termination](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Queue.ts).
[^pubsub]: [Effect 4.2.1 broadcast and replay](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PubSub.ts).
[^semaphore]: [Effect 4.2.1 scoped permit acquisition](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Semaphore.ts).
[^ref]: [Effect 4.2.1 atomic updates](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Ref.ts).
[^synchronized]: [Effect 4.2.1 serialized updates](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/SynchronizedRef.ts).
[^tx]: [Effect 4.2.1 transaction journal and retries](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/TxRef.ts).
[^mutex]: [opencode keyed mutex tests at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/test/effect/keyed-mutex.test.ts).
[^shared]: [Effect 4.2.1 shared array constraints](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workers/SharedMemory.ts).
