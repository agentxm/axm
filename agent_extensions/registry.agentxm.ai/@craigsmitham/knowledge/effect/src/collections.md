---
type: Checklist
title: Collections
description: Evaluate whether collection representation and operations preserve identity, cardinality, ordering, and safety.
tags: [effect, effect-v4, array, chunk, hashmap, record, collections, equality, hash, nonemptyarray]
status: stable
sources:
  - id: effect-chunk
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Chunk.ts
    title: Effect 4.2.1 persistent sequences
  - id: effect-hashmap
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/HashMap.ts
    title: Effect 4.2.1 lookup, mutation, and custom hashes
  - id: applied-key
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/workspace-features/src/discovery/packaging/read.test.ts
    title: AXM at 3ba5726 (Effect 4.2.1) distinct package observations
  - id: effect-equal
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/migration/equality.md
    title: Effect 4.2.1 structural equality and byReference
  - id: effect-hash
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Hash.ts
    title: Effect 4.2.1 hash caching and custom implementations
  - id: effect-array
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Array.ts
    title: Effect 4.2.1 lookup, narrowing, and transformations
  - id: effect-iterable
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Iterable.ts
    title: Effect 4.2.1 unbounded ranges and take
generated: { by: codex/gpt-6, at: 2026-12-12T13:54:51Z }
---

# Collections

- [ ] Match the collection to the operations callers need. Arrays support
  positional access, `Chunk` supports persistent concatenation, records
  expose property keys, and `HashMap` supports value-based lookup.[^effect-chunk][^effect-hashmap]
- [ ] Define observable order and duplicate handling before indexing. If two
  observations with the same ID must survive, include the distinguishing
  context in the key or group the values.[^applied-key]
- [ ] Check key identity. Effect v4 compares plain objects and arrays
  structurally by default. Use explicit identity for opaque values or when
  distinct instances must remain distinct.[^effect-equal]
- [ ] Keep keys immutable after hashing because hashes are cached. For custom
  `Equal` and `Hash` implementations, verify that equal keys have equal
  hashes and that a collision alone cannot identify a key.[^effect-hash][^effect-hashmap]
- [ ] Use safe lookup such as `Array.get` or `HashMap.get` where presence is
  uncertain. Narrow to a non-empty array before relying on a first
  element.[^effect-array][^effect-hashmap]
- [ ] Keep mutable builders local. Check that a published result cannot change
  through an alias to a reused buffer.
- [ ] Verify which inputs survive filtering, partitioning, or grouping and
  which positions correspond to outputs. For effectful traversal, check
  [iteration semantics](iteration.md).[^effect-array]
- [ ] Bound consumption before materializing a large or unbounded source.
  Preserve a lazy iterable or [stream](streams.md) when consumers can stop
  early.[^effect-iterable]
- [ ] Test empty, singleton, duplicate, missing-key, and ordering-sensitive
  cases as applicable. Try a new object with the same fields as a stored key.

[^effect-chunk]: [Effect 4.2.1 persistent sequences](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Chunk.ts).
[^effect-hashmap]: [Effect 4.2.1 lookup, mutation, and custom hashes](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/HashMap.ts).
[^applied-key]: [AXM at 3ba5726 (Effect 4.2.1) distinct package observations](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/workspace-features/src/discovery/packaging/read.test.ts).
[^effect-equal]: [Effect 4.2.1 structural equality and byReference](https://github.com/Effect-TS/effect/blob/effect%404.2.1/migration/equality.md).
[^effect-hash]: [Effect 4.2.1 hash caching and custom implementations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Hash.ts).
[^effect-array]: [Effect 4.2.1 lookup, narrowing, and transformations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Array.ts).
[^effect-iterable]: [Effect 4.2.1 unbounded ranges and take](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Iterable.ts).
