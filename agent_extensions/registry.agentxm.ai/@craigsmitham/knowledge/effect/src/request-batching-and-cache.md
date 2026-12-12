---
type: Checklist
title: Request batching and cache
description: Evaluate whether request coalescing and value reuse have complete identity, bounded lifetime, failure, and invalidation policies.
tags: [effect, effect-v4, requestresolver, batch, tenant, deduplication, cache, scopedcache, ttl, invalidation, cancellation]
status: stable
sources:
  - id: resolver
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/RequestResolver.ts
    title: Effect 4.2.1 batch keys and entry completion
  - id: cache
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Cache.ts
    title: Effect 4.2.1 cache lookup and expiry contracts
  - id: context
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/RequestResolver.test.ts
    title: Effect 4.2.1 first-caller and per-entry contexts
  - id: phase
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/supporting/registry-client/src/read-phase.ts
    title: AXM registry batch and cache keys at 3ba5726 (Effect 4.2.1)
  - id: cancellation
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Cache.test.ts
    title: Effect 4.2.1 cancellation and replacement tests
  - id: cleanup
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ScopedCache.test.ts
    title: Effect 4.2.1 entry lifecycle tests
  - id: scoped
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ScopedCache.ts
    title: Effect 4.2.1 resource ownership and lazy expiry
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:13Z }
---

# Request batching and cache

- [ ] Separate batching nearby requests, sharing an in-flight lookup and
  retaining completed results. Verify which callers share a resolver or cache
  and for how long.[^resolver][^cache]
- [ ] Group requests by the inputs that must be common to a backend call. The
  batch runner uses its first caller's context. Group by tenant and
  authorization when relevant. For per-entry work, use `entry.context` or
  `RequestResolver.fromEffect`.[^resolver][^context]
- [ ] Enforce backend batch limits and match every response to its request,
  including missing and failed entries. A `preCheck` that bypasses batching
  must arrange completion separately.[^resolver][^phase]
- [ ] Use a complete cache key for each result, including any relevant tenant,
  permissions, locale or version. Test equivalent keys and distinct callers
  whose requests look alike.[^phase]
- [ ] Set capacity and time to live from memory and freshness needs. `Cache`
  retains failures too. Consider `Cache.makeWith` and zero TTL for transient
  failures that should allow fresh lookups.[^cache][^phase]
- [ ] Test concurrent misses and cancellation. One waiting `Cache.get` caller
  can leave while others continue. When the last caller leaves, verify
  interruption and a fresh lookup during cleanup. Check cancellation of
  already-running backend batches separately.[^cancellation][^phase]
- [ ] Give invalidation and refresh an owner. Test a write or invalidation
  during an in-flight lookup and expiry or eviction during
  use.[^cancellation][^cleanup]
- [ ] Use `Cache` for ordinary values. `ScopedCache` owns each entry's
  lifetime. Eviction, refresh or invalidation can close a resource still in
  use, and expiry cleanup is lazy. Use [scoped
  borrowing](keyed-resource-sharing.md) if active users must delay
  release.[^scoped][^cleanup]

For persistent entries see [Key-value storage](key-value-storage.md). For reactive
graphs see [Atoms and invalidation](reactivity.md).

[^resolver]: [Effect 4.2.1 batch keys and entry completion](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/RequestResolver.ts).
[^cache]: [Effect 4.2.1 cache lookup and expiry contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Cache.ts).
[^context]: [Effect 4.2.1 first-caller and per-entry contexts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/RequestResolver.test.ts).
[^phase]: [AXM registry batch and cache keys at 3ba5726 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/supporting/registry-client/src/read-phase.ts).
[^cancellation]: [Effect 4.2.1 cancellation and replacement tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Cache.test.ts).
[^cleanup]: [Effect 4.2.1 entry lifecycle tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ScopedCache.test.ts).
[^scoped]: [Effect 4.2.1 resource ownership and lazy expiry](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ScopedCache.ts).
