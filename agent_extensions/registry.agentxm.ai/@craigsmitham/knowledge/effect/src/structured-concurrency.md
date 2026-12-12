---
type: Checklist
title: Structured concurrency
description: Evaluate whether every child fiber has an owner, bounded policy, observable failure, and deterministic shutdown.
tags: [effect, effect-v4, fiber, forkchild, forkscoped, race, fiber-map, supervision, interruption, shutdown, deadlock]
status: stable
sources:
  - id: forks
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts
    title: Effect 4.2.1 fork, race and concurrent traversal contracts
  - id: worker
    resource: https://github.com/livestorejs/livestore/blob/b7e3d4a777128e8720f1a128b5ee5c41d1c16285/packages/%40livestore/webmesh/src/worker/mod.ts
    title: LiveStore scoped Webmesh worker at b7e3d4a (Effect 4.1.4)
  - id: race-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts
    title: Effect 4.2.1 race interruption tests
  - id: set
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FiberSet.test.ts
    title: Effect 4.2.1 collection shutdown and join tests
  - id: map
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FiberMap.test.ts
    title: Effect 4.2.1 keyed worker replacement and join tests
  - id: handle
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FiberHandle.test.ts
    title: Effect 4.2.1 single worker replacement tests
  - id: supervisor
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Supervisor.ts
    title: Effect 4.2.1 supervisor installation and lifetime
  - id: diagnostics
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/FiberDiagnostics.ts
    title: Effect 4.2.1 fiber snapshots and stall reports
generated: { by: codex/gpt-6, at: 2026-12-12T13:57:44Z }
---

# Structured concurrency

- [ ] Choose the worker's lifetime. `Effect.forkChild` ties it to the parent
  fiber, while `forkScoped` or `forkIn` ties it to a scope that can outlive the
  forker. Assign explicit shutdown responsibility for detached
  work.[^forks][^worker]
- [ ] Verify the winner policy. `Effect.race` waits for a success when one
  branch fails first, while `raceFirst` takes the first completion. Account for
  time to interrupt losers and finish their finalizers.[^forks][^race-tests]
- [ ] Bound parallelism by downstream capacity and [choose how traversal
  handles sibling failures](iteration.md). Check whether [foreign
  adapters](wrapping.md) honor cancellation or only stop waiting.[^forks]
- [ ] Consider `FiberSet` for a dynamic collection, `FiberMap` for workers by
  key or `FiberHandle` for a replaceable worker. Check what happens when a
  replacement starts while the old worker is still cleaning
  up.[^set][^map][^handle]
- [ ] Observe failures through joining or explicit reporting. A failed
  `FiberSet.join` or `FiberMap.join` leaves siblings running. Arrange
  cancellation separately when one failure must stop the group.[^set][^map]
- [ ] Test the shutdown sequence under parent interruption, worker replacement
  and races. Stop intake, await or interrupt workers, then close the resources
  they still need.[^worker][^map][^race-tests]
- [ ] For diagnostics, install an experimental `Supervisor` before the fibers
  of interest start. It observes workers without owning them. Experimental
  `FiberDiagnostics` can show waits, parents and unjoined defects. A quiet
  interval alone cannot establish deadlock.[^supervisor][^diagnostics]

[^forks]: [Effect 4.2.1 fork, race and concurrent traversal contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts).
[^worker]: [LiveStore scoped Webmesh worker at b7e3d4a (Effect 4.1.4)](https://github.com/livestorejs/livestore/blob/b7e3d4a777128e8720f1a128b5ee5c41d1c16285/packages/%40livestore/webmesh/src/worker/mod.ts).
[^race-tests]: [Effect 4.2.1 race interruption tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts).
[^set]: [Effect 4.2.1 collection shutdown and join tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FiberSet.test.ts).
[^map]: [Effect 4.2.1 keyed worker replacement and join tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FiberMap.test.ts).
[^handle]: [Effect 4.2.1 single worker replacement tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FiberHandle.test.ts).
[^supervisor]: [Effect 4.2.1 supervisor installation and lifetime](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Supervisor.ts).
[^diagnostics]: [Effect 4.2.1 fiber snapshots and stall reports](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/FiberDiagnostics.ts).
