---
type: Checklist
title: Keyed resource sharing
description: Evaluate whether live resources shared by key have complete identity, scoped borrowing, bounded retention, and safe release.
tags: [effect, effect-v4, rcmap, layermap, pool, keyed-resource, scope, preload, capacity, idle-ttl, invalidation]
status: stable
sources:
  - id: rcmap
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/RcMap.ts
    title: Effect 4.2.1 reference counting, capacity and invalidation
  - id: layers
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/LayerMap.ts
    title: Effect 4.2.1 keyed service contexts
  - id: pool
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Pool.ts
    title: Effect 4.2.1 pool sizing and leases
  - id: guide
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/05_resources/30_layer-map.ts
    title: Effect 4.2.1 tenant layer lookup
  - id: tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/RcMap.test.ts
    title: Effect 4.2.1 resource lifetime and failure tests
  - id: preload
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/LayerMap.test.ts
    title: Effect 4.2.1 preload and idle TTL tests
  - id: locations
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/src/location-services.ts
    title: opencode failed location build invalidation at ea5c269 (Effect 4.1.0)
generated: { by: codex/gpt-6, at: 2026-12-12T13:57:45Z }
---

# Keyed resource sharing

- [ ] Choose `RcMap` for a shared live resource per key or unstable `LayerMap`
  for layer-built services by key. For ordinary values see [Request batching
  and cache](request-batching-and-cache.md).[^rcmap][^layers]
- [ ] For interchangeable resources, consider a `Pool`. Check its size,
  concurrency per item and policy for invalidating a broken item before
  reuse.[^pool]
- [ ] Include every relevant identity in the key, such as tenant, endpoint,
  region or credential version. Verify equivalent keys share one acquisition
  and different keys stay independent.[^guide][^tests]
- [ ] Borrow within a scope covering actual use. Keep the owner alive until
  borrowers finish. Closing an `RcMap` releases entries still in the map even
  with outstanding borrowers.[^rcmap][^tests]
- [ ] Choose idle retention from resource cost and reconnect tolerance. Idle
  entries count toward `RcMap` capacity. At capacity a new key fails with
  `ExceededCapacityError` instead of evicting an entry.[^rcmap]
- [ ] Check readiness with `LayerMap.make`. It skips `preloadKeys` with zero
  idle time to live (the default). An attempted preload can fail
  construction.[^preload]
- [ ] Specify whether to retain or retry failed acquisition. Test failure with
  a nonzero idle TTL. When invalidating a failed build, avoid removing a newer
  replacement.[^tests][^locations]
- [ ] Test last-borrower release, expiry, interrupted acquisition and
  invalidation during use. Invalidation removes a key immediately, so a new
  acquisition can overlap the old resource until its borrowers release
  it.[^rcmap][^tests]

[^rcmap]: [Effect 4.2.1 reference counting, capacity and invalidation](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/RcMap.ts).
[^layers]: [Effect 4.2.1 keyed service contexts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/LayerMap.ts).
[^pool]: [Effect 4.2.1 pool sizing and leases](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Pool.ts).
[^guide]: [Effect 4.2.1 tenant layer lookup](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/05_resources/30_layer-map.ts).
[^tests]: [Effect 4.2.1 resource lifetime and failure tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/RcMap.test.ts).
[^preload]: [Effect 4.2.1 preload and idle TTL tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/LayerMap.test.ts).
[^locations]: [opencode failed location build invalidation at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/src/location-services.ts).
