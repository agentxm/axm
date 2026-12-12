---
type: Checklist
title: Atoms and invalidation
description: Check stale reactive reads, registry isolation, subscription cleanup, and hydration when using Effect atoms.
tags: [effect, effect-v4, reactivity, atom, atomregistry, invalidation, subscription, hydration, asyncresult]
status: stable
sources:
  - id: registry
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/reactivity/AtomRegistry.ts
    title: Effect 4.2.1 registry state and lifetime
  - id: atom
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/reactivity/Atom.ts
    title: Effect 4.2.1 dependencies and memoized families
  - id: reactivity
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/reactivity/Reactivity.ts
    title: Effect 4.2.1 process-local invalidation
  - id: async
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/reactivity/AsyncResult.ts
    title: Effect 4.2.1 retained values and waiting state
  - id: hydration
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/reactivity/Hydration.test.ts
    title: Effect 4.2.1 hydration ordering tests
  - id: replica
    resource: https://github.com/lucas-barake/effect-local/blob/4ad70672bb7e4d5199546b4f33845d3d5e8cca23/packages/local-rpc/test/ReplicaAtom.test.ts
    title: effect-local replica mounts and retention tests
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# Atoms and invalidation

`effect/reactivity` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Give the `AtomRegistry` a lifetime and sharing boundary. Test two sessions
  using the same atom when their state must remain isolated.[^registry]
- [ ] Include all identity inputs in `Atom.family` arguments. Check that equivalent
  keys reuse the intended atom and that distinct queries do not share
  results.[^atom][^replica]
- [ ] In derived reads, track inputs that must trigger recomputation. Use `get.once`
  only for a snapshot that should not establish a dependency.[^atom][^registry]
- [ ] Match successful mutations to the keys read by subscribers. Only subscribers on
  the same `Reactivity` service receive the signal. Identify how writes through other
  instances reach them.[^reactivity]
- [ ] Distinguish a missing initial value, a refresh with a retained value and a
  failed refresh. A `waiting` flag alone cannot tell them apart.[^async]
- [ ] Release subscriptions and mounts with their owner. Justify any idle retention
  or `keepAlive` and test remounting after disposal.[^registry][^replica]
- [ ] When hydrating a registry, exercise an invalid seed, a refresh during mount and
  a late streamed value. Check that an older result cannot replace newer local
  state.[^hydration]

For reuse outside a reactive graph, see [Request batching and cache](request-batching-and-cache.md).

[^registry]: [Effect 4.2.1 registry state and lifetime](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/reactivity/AtomRegistry.ts).

[^atom]: [Effect 4.2.1 dependencies and memoized families](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/reactivity/Atom.ts).

[^reactivity]: [Effect 4.2.1 process-local invalidation](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/reactivity/Reactivity.ts).

[^async]: [Effect 4.2.1 retained values and waiting state](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/reactivity/AsyncResult.ts).

[^hydration]: [Effect 4.2.1 hydration ordering tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/reactivity/Hydration.test.ts).

[^replica]: [effect-local replica mounts and retention tests](https://github.com/lucas-barake/effect-local/blob/4ad70672bb7e4d5199546b4f33845d3d5e8cca23/packages/local-rpc/test/ReplicaAtom.test.ts).
