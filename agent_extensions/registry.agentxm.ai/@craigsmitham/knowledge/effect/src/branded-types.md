---
type: Checklist
title: Branded types
description: Evaluate whether meaningful scalar identities and refinements prevent invalid substitution without weakening boundary validation.
tags: [effect, effect-v4, brand, schema, nominal-types, refined-types, identity]
status: stable
sources:
  - id: applied-paths
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-model/src/unstable/path-types.ts
    title: AXM at 3ba5726 (Effect 4.2.1) absolute and relative path schemas
  - id: effect-brand
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Brand.ts
    title: Effect 4.2.1 brand keys and constructors
  - id: effect-schema-brand
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schema.ts
    title: Effect 4.2.1 brand and fromBrand
  - id: effect-brand-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Brand.test.ts
    title: Effect 4.2.1 nominal and checked construction tests
generated: { by: codex/gpt-6, at: 2026-12-12T13:56:00Z }
---

# Branded types

- [ ] Identify a concrete substitution that should fail to compile, such as
  mixing absolute and relative paths. Reuse an existing distinct type when it
  already prevents that mistake.[^applied-paths]
- [ ] Use `Brand.nominal` or `Schema.brand` for type-level identity. Both leave
  the runtime representation unchanged. Give different concepts distinct
  brand keys even when their definitions live in separate modules.[^effect-brand][^effect-schema-brand]
- [ ] Give each invariant one validating constructor or schema. Use
  `Schema.fromBrand` to reuse a brand constructor's checks, or apply checks
  before branding the schema.[^effect-schema-brand][^applied-paths]
- [ ] [Decode external inputs](schema-boundaries.md) before treating them as
  trusted. For checked brand constructors, use `.result` to handle invalid
  values without throwing.[^effect-brand]
- [ ] Preserve the brand through the service and domain signatures where
  substitution would matter. Recheck constraints after arithmetic or
  transformations that can invalidate them.
- [ ] Restore the intended brand when rebuilding from a schema representation
  or generated schema code. Those forms omit the brand.[^effect-schema-brand]
- [ ] Use a negative type test for substitution, a runtime rejection case
  for each refinement, and encode/decode tests for values crossing a
  boundary.[^effect-brand-tests]

[^applied-paths]: [AXM at 3ba5726 (Effect 4.2.1) absolute and relative path schemas](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-model/src/unstable/path-types.ts).
[^effect-brand]: [Effect 4.2.1 brand keys and constructors](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Brand.ts).
[^effect-schema-brand]: [Effect 4.2.1 brand and fromBrand](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schema.ts).
[^effect-brand-tests]: [Effect 4.2.1 nominal and checked construction tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Brand.test.ts).
