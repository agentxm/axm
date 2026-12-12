---
type: Checklist
title: Services and layers
description: Evaluate whether capabilities, implementations, dependency graphs, lifetimes, and runtime boundaries remain explicit and replaceable.
tags: [effect, effect-v4, context, service, layer, dependency-injection]
status: stable
sources:
  - id: effect-services
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/01_effect/03_services/01_service.ts
    title: Effect 4.1.0 service basics
  - id: effect-layers
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/01_effect/03_services/20_layer-composition.ts
    title: Effect 4.1.0 layer composition (SQL example requires correction)
  - id: applied-opencode
    resource: https://github.com/anomalyco/opencode/blob/dc4449df0d52199704ea4989a5a993ebbc605612/packages/stats/server/src/server.ts
    title: Historical opencode layer composition at dc4449d (Effect 4.0.0-beta.83)
  - id: applied-opencode-version
    resource: https://github.com/anomalyco/opencode/blob/dc4449df0d52199704ea4989a5a993ebbc605612/package.json
    title: opencode Effect beta.83 catalog at dc4449d
  - id: effect-sql-statements
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/sql/Statement.ts
    title: Effect 4.1.0 SQL parameter compilation
  - id: effect-functions
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/01_effect/01_basics/02_effect-fn.ts
    title: Effect 4.1.0 reusable generator functions
  - id: effect-crypto
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/CHANGELOG.md#410
    title: Effect 4.1.0 crypto provisioning migration
  - id: effect-memo
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Layer.test.ts
    title: Effect 4.2.1 Memo map sharing tests
  - id: effect-layer-ref
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/LayerRef.ts
    title: Effect 4.2.1 Lazy acquisition and preloading
  - id: effect-ready
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpRouter.ts
    title: Effect 4.2.1 Web handler readiness and disposal
generated: { by: codex/gpt-6, at: 2026-12-12T03:39:03Z }
---

# Services and layers

- [ ] Define one coherent capability per `Context.Service` with a stable,
  package/path-qualified identifier and the smallest public interface callers
  need, rather than exposing a concrete adapter.[^effect-services]
- [ ] Make each method's success, expected error, and service requirements
  explicit in its Effect type. For a [module accessor](module-apis.md) that
  looks up the service, verify callers can see that requirement too.
- [ ] Keep implementation construction, configuration, resource acquisition,
  and dependencies in a layer instead of hiding them in service methods;
  follow local placement conventions for static members, exported layers, or
  dependency-open factories.[^effect-layers]
- [ ] Use `Effect.fn("Operation.name")` for reusable generator functions at
  meaningful tracing boundaries and `Effect.fnUntraced` when no span is needed;
  keep pure helpers ordinary functions and one-off programs as Effect
  values.[^effect-functions]
- [ ] Expose layer inputs, outputs, and build failures. Use
  `Layer.forkMemoMap` with `fresh` to rebuild selected layers. Verify other
  shared dependencies retain their identity.[^effect-layers][^effect-memo]
- [ ] Build resources in the owning scope. Test `LayerRef` build failures on
  first use for lazy acquisition and at construction with `preload: true`. Keep
  the build error in the construction type when preload can be
  true.[^effect-layer-ref]
- [ ] Provide production layers at an application boundary rather than
  repeatedly deep inside business logic; explicitly provide required crypto
  family layers, which are no longer included in platform `*Services`
  bundles.[^effect-crypto]
- [ ] Exhaust or translate the expected error channel before handing a program
  to a runtime that requires `E = never`; do not erase failures mechanically.
- [ ] Test through the same service tag with a deterministic substitute, and
  include layer construction and finalization where those can fail.
- [ ] For a web handler built with `HttpRouter.toWebHandler`, await `ready()`
  before reporting readiness. Test a failed layer build and dispose of the
  handler on shutdown.[^effect-ready]

## Resources

- [Memo map sharing tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Layer.test.ts)
- [Lazy acquisition and preloading](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/LayerRef.ts)
- [Web handler readiness and disposal](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpRouter.ts)
- [Service basics](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/01_effect/03_services/01_service.ts)
- [Layer composition (composition example only)](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/01_effect/03_services/20_layer-composition.ts) —
  its `findById` SQL incorrectly quotes `${id}`. Remove those SQL quotes:
  the tagged template supplies a placeholder and bind value, and quoting the
  placeholder makes it a string literal.[^effect-sql-statements] Decode selected
  rows as described in [SQL](sql.md); the sample's generic row type does not
  validate them.
- [Historical layer graph in opencode (Effect beta.83)](https://github.com/anomalyco/opencode/blob/dc4449df0d52199704ea4989a5a993ebbc605612/packages/stats/server/src/server.ts) —
  conceptual composition evidence only. Its `Config.number`, `Config.string`,
  and `effect/unstable/http` import predate released v4.[^applied-opencode-version]

[^effect-services]: Effect service interfaces and namespaced identifiers.
[^effect-layers]: Effect layer composition and public requirements.

[^effect-functions]: [Effect 4.1.0 reusable generator functions](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/01_effect/01_basics/02_effect-fn.ts).

[^applied-opencode-version]: opencode Effect beta.83 catalog at dc4449d.
[^effect-sql-statements]: Effect SQL parameter compilation.

[^effect-crypto]: [Effect crypto provisioning migration](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/CHANGELOG.md#410).

[^effect-memo]: Effect 4.2.1 Memo map sharing tests.

[^effect-layer-ref]: Effect 4.2.1 Lazy acquisition and preloading.

[^effect-ready]: Effect 4.2.1 Web handler readiness and disposal.
