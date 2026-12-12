---
type: Checklist
title: Module APIs and exports
description: Evaluate whether callers can discover, compose, and safely depend on a reusable Effect module's public API.
tags: [effect, effect-v4, modules, exports, typescript, dual, composition, public-api]
status: stable
sources:
  - id: applied-api
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-content/src/index.ts
    title: AXM at 3ba5726 (Effect 4.2.1) extension content entry point
  - id: applied-consumer
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-content/src/content/external-metadata-is-descriptive.spec.ts
    title: AXM at 3ba5726 (Effect 4.2.1) skill metadata consumer test
  - id: module
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PathFilter.ts
    title: Effect 4.2.1 PathFilter model and operations
  - id: skill
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Skill.ts
    title: Effect 4.2.1 frontmatter schema and inferred type
  - id: accessor
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClient.ts
    title: Effect 4.2.1 unstable HttpClient service and accessors
  - id: options
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/.agents/skills/effect-development/SKILL.md
    title: Effect 4.2.1 contributor conventions for options
  - id: dual
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Function.ts
    title: Effect 4.2.1 dual dispatch and overloads
  - id: exports
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/index.ts
    title: Effect 4.2.1 root namespace exports
  - id: entry
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/package.json
    title: Effect 4.2.1 package export map
  - id: calls
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/PathFilter.test.ts
    title: Effect 4.2.1 direct and piped PathFilter tests
  - id: types
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Option.tst.ts
    title: Effect 4.2.1 Option inference and narrowing tests
generated: { by: codex/gpt-6, at: 2026-12-12T13:56:00Z }
---

# Module APIs and exports

- [ ] Give one module ownership of a concept's public model, constructors,
  guards, and operations. Callers should be able to use the concept without
  knowing how its implementation is split across files.[^applied-api][^applied-consumer]
- [ ] Prefer named exports. When sibling operations share a vocabulary,
  let the module qualify them, as in the unstable `PathFilter.select` and
  `PathFilter.match`. Keep names clear for direct imports.[^module]
- [ ] Check that familiar names such as `make`, `fromX`, `toX`, `isX`, and
  `getOption` accurately convey construction, conversion direction, type
  narrowing, and absence.
- [ ] Derive the decoded type from its [schema](schema-boundaries.md).
  The unstable `effect/ai/Skill` module names both its schema and the type
  inferred from `typeof Frontmatter.Type` as `Frontmatter`. Keep any distinct
  wire type explicit.[^skill]
- [ ] Keep pure transformations usable without a runtime. Expose success,
  failure, and required [services](services-and-layers.md) in `Effect<A, E, R>`.
  A service accessor can save repeated lookups while keeping the dependency
  visible in `R`.[^accessor]
- [ ] Prefer readonly inputs and inline options for a single operation.
  Use `readonly limit?: number | undefined` when callers may pass explicit
  `undefined`. Extract a type for a shared contract or complex conditional
  types.[^options]
- [ ] When both direct and piped calls help, implement them once with
  `Function.dual`. Put `self` first in direct calls and supply it through
  `pipe` in the curried form. When `match(filter, path)` and
  `match(path, options)` have equal arity, use a reliable predicate or
  keep one form.[^dual][^module]
- [ ] Document and preserve supported imports. For example, Effect exports
  `PathFilter` from both `effect` and `effect/PathFilter`. Check the published
  export map for unintended access to private files.[^exports][^entry]
- [ ] Document each public operation's purpose, failure behavior, and important
  preconditions, including when a constructor can throw. Show a representative
  call using a supported import.
- [ ] [Test](testing.md) the public imports as a consumer. Check runtime
  results for each call form and use type tests for inference, narrowing,
  rejected inputs, and overload selection.[^calls][^types]

[^applied-api]: [AXM at 3ba5726 (Effect 4.2.1) extension content entry point](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-content/src/index.ts).
[^applied-consumer]: [AXM at 3ba5726 (Effect 4.2.1) skill metadata consumer test](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-content/src/content/external-metadata-is-descriptive.spec.ts).
[^module]: [Effect 4.2.1 PathFilter model and operations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PathFilter.ts).
[^skill]: [Effect 4.2.1 frontmatter schema and inferred type](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Skill.ts).
[^accessor]: [Effect 4.2.1 unstable HttpClient service and accessors](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClient.ts).
[^options]: [Effect 4.2.1 contributor conventions for options](https://github.com/Effect-TS/effect/blob/effect%404.2.1/.agents/skills/effect-development/SKILL.md).
[^dual]: [Effect 4.2.1 dual dispatch and overloads](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Function.ts).
[^exports]: [Effect 4.2.1 root namespace exports](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/index.ts).
[^entry]: [Effect 4.2.1 package export map](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/package.json).
[^calls]: [Effect 4.2.1 direct and piped PathFilter tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/PathFilter.test.ts).
[^types]: [Effect 4.2.1 Option inference and narrowing tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Option.tst.ts).
