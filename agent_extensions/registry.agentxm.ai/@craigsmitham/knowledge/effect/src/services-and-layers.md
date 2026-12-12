---
type: Checklist
title: Services and layers
description: Evaluate whether capabilities, implementations, dependency graphs, lifetimes, and runtime boundaries remain explicit and replaceable.
tags: [effect, effect-v4, context, service, reference, layer, dependency-injection, memomap, managedruntime, preload, readiness, runpromiseexit]
status: stable
sources:
  - id: services
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/03_services/01_service.ts
    title: Effect 4.2.1 service interfaces and identifiers
  - id: reference
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Context.test.ts
    title: Effect 4.2.1 reference default caching tests
  - id: project
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/src/project.ts
    title: opencode project service and clock substitution at ea5c269 (Effect 4.1.0)
  - id: layers
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Layer.ts
    title: Effect 4.2.1 layer construction and composition
  - id: functions
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/01_basics/02_effect-fn.ts
    title: Effect 4.2.1 reusable generator functions
  - id: memo
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Layer.test.ts
    title: Effect 4.2.1 memo map sharing tests
  - id: layer-ref
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/LayerRef.ts
    title: Effect 4.2.1 lazy layer acquisition
  - id: preload
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/LayerRef.tst.ts
    title: Effect 4.2.1 preload error types
  - id: crypto
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/CHANGELOG.md#410
    title: Effect 4.2.1 crypto service migration
  - id: managed
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ManagedRuntime.ts
    title: Effect 4.2.1 cached build errors and disposal
  - id: runtime
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ManagedRuntime.test.ts
    title: Effect 4.2.1 runtime disposal tests
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:12Z }
---

# Services and layers

- [ ] Give each `Context.Service` a stable, unique identifier and a small
  interface. For an optional override, use `Context.Reference` only when a
  lazily computed, cached default is safe to share.[^services][^reference]
- [ ] Check the success type, expected errors and remaining service
  requirements of each method. A [module accessor](module-apis.md) that looks
  up the service must expose that requirement too.[^services]
- [ ] Build shared dependencies and long-lived resources in the owning layer.
  Leave request-specific inputs and shorter [lifetimes](resource-safety.md)
  with each call. Verify a test implementation can supply the same
  service.[^project][^layers]
- [ ] For reusable generators, use `Effect.fn("Operation.name")` where a span
  adds value or `Effect.fnUntraced` when tracing is unnecessary. Keep pure
  helpers ordinary functions.[^functions]
- [ ] Check the composed layer's inputs, outputs and build errors. Use
  `Layer.provide` to keep a supplied dependency internal or
  `Layer.provideMerge` to expose it to callers too.[^layers]
- [ ] Check which resources should be shared. Reuse the same layer instance
  within a memo map. To rebuild selected layers in a child map, use the `fresh`
  option of `Layer.forkMemoMap` and check that other dependencies stay
  shared.[^memo]
- [ ] For unstable `LayerRef`, test lazy acquisition failures on first use.
  When `preload` can be true, include build failure in the construction type
  and test failure at startup.[^layer-ref][^preload]
- [ ] Provide production services at the application boundary. Supply required
  crypto families explicitly because platform `*Services` bundles omit
  them.[^crypto]
- [ ] Account for cached `ManagedRuntime` build failures. For transient errors,
  retry inside the layer or dispose and recreate the runtime. Verify disposal
  finishes in-flight cleanup before layer release.[^managed][^runtime]
- [ ] Choose how failures reach the host. At a Promise boundary, use
  `runPromiseExit` when the caller needs the full `Exit`, including typed
  failures, defects and interruption. Test build failures as well as operation
  failures.[^managed]

For handler readiness and disposal see [HTTP server lifetimes](http-server.md).

[^services]: [Effect 4.2.1 service interfaces and identifiers](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/03_services/01_service.ts).
[^reference]: [Effect 4.2.1 reference default caching tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Context.test.ts).
[^project]: [opencode project service and clock substitution at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/src/project.ts).
[^layers]: [Effect 4.2.1 layer construction and composition](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Layer.ts).
[^functions]: [Effect 4.2.1 reusable generator functions](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/01_basics/02_effect-fn.ts).
[^memo]: [Effect 4.2.1 memo map sharing tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Layer.test.ts).
[^layer-ref]: [Effect 4.2.1 lazy layer acquisition](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/LayerRef.ts).
[^preload]: [Effect 4.2.1 preload error types](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/LayerRef.tst.ts).
[^crypto]: [Effect 4.2.1 crypto service migration](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/CHANGELOG.md#410).
[^managed]: [Effect 4.2.1 cached build errors and disposal](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ManagedRuntime.ts).
[^runtime]: [Effect 4.2.1 runtime disposal tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ManagedRuntime.test.ts).
