---
type: Checklist
title: Module APIs and exports
description: Evaluate whether callers can discover, compose, and safely depend on a reusable Effect module's public API.
tags: [effect, effect-v4, modules, exports, typescript, dual, composition, public-api]
status: stable
sources:
  - id: module
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PathFilter.ts
    title: Effect 4.2.1 PathFilter model, operations, and optional arguments
  - id: exports
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/index.ts
    title: Effect 4.2.1 Root namespace exports
  - id: entry
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/package.json
    title: Effect 4.2.1 Source and published entry points
  - id: skill
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Skill.ts
    title: Effect 4.2.1 Skill frontmatter schema and inferred type
  - id: accessor
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClient.ts
    title: Effect 4.2.1 HttpClient service, methods, and accessors
  - id: options
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/.agents/skills/effect-development/SKILL.md
    title: Effect 4.2.1 Options conventions
  - id: dual
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Function.ts
    title: Effect 4.2.1 Function.dual dispatch and overloads
  - id: calls
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/PathFilter.test.ts
    title: Effect 4.2.1 Direct and piped PathFilter tests
  - id: types
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Option.tst.ts
    title: Effect 4.2.1 Option inference and narrowing tests
  - id: applied-api
    resource: https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/packages/core/extension-content/src/index.ts
    title: AXM extension content entry point at b634b79 (Effect 4.2.1)
  - id: applied-consumer
    resource: https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/packages/core/extension-content/src/content/external-metadata-is-descriptive.spec.ts
    title: AXM skill metadata consumer test at b634b79 (Effect 4.2.1)
generated: { by: codex/gpt-6, at: 2026-12-12T03:39:03Z }
---

# Module APIs and exports

- [ ] Give one module ownership of a concept's public model, constructors,
  guards, and operations. Check that callers can use the concept without
  knowing how its implementation is split across files.
- [ ] Prefer named exports. When sibling operations share a vocabulary, let
  the module qualify them, as in `PathFilter.select` and `PathFilter.match`.
  Keep individual names clear when callers import them directly.[^module]
- [ ] Use familiar names consistently across related APIs. Check that `make`,
  `fromX`, `toX`, `isX`, and `getOption` accurately describe construction,
  conversion direction, narrowing, and absence. Document any preconditions
  that can make construction throw.
- [ ] Derive a schema's decoded type from the schema. When they describe the
  same concept, consider a shared name such as `Skill.Frontmatter`. Keep a
  different wire type explicit.[^skill]
- [ ] Keep pure transformations usable without a runtime. Expose success,
  failure, and required services in `Effect<A, E, R>`. Add a service accessor
  when it saves callers repeated lookup and still exposes the dependency in
  `R`.[^accessor]
- [ ] Prefer readonly inputs and inline options for a single operation. Use
  `readonly limit?: number | undefined` when callers may pass explicit
  `undefined`. Extract a named type for a shared options contract or complex
  conditional types.[^options]
- [ ] When both data-first and data-last calls are useful, implement them
  once with `Function.dual`. Put `self` first in direct calls and supply it
  through `pipe` in the curried form. If optional arguments make arity
  ambiguous, use a reliable predicate or keep one call form.[^dual]
- [ ] Expose only intended entry points. Reserve namespace re-exports for a
  documented public boundary, import internal dependencies directly, and
  verify the published package keeps private paths inaccessible.[^exports]
- [ ] Document each public operation's purpose, failure behavior, and important
  preconditions. Include a representative call that uses a supported import.
- [ ] Exercise the public imports as a consumer. Check runtime results for
  each call form and use type tests for significant inference, narrowing,
  rejected inputs, and overload selection.[^calls]

## Resources

- [PathFilter model, operations, and optional arguments](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PathFilter.ts) and [Function.dual dispatch and overloads](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Function.ts) show why `match(filter, path)`
  and `match(path, options)` need more than an argument count to distinguish
  them. The latter returns a function for `pipe(filter, match(path, options))`.
  The model itself needs no `.pipe` method.
- [Root namespace exports](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/index.ts) and [Source and published entry points](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/package.json) show how Effect supports
  `import { PathFilter } from "effect"` and
  `import * as PathFilter from "effect/PathFilter"`. Choose the import paths
  a package will support before adding re-exports. Follow local file naming
  conventions and preserve supported imports during incremental adoption.
- [Skill frontmatter schema and inferred type](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Skill.ts), [HttpClient service, methods, and accessors](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/http/HttpClient.ts), and [Options conventions](https://github.com/Effect-TS/effect/blob/effect%404.2.1/.agents/skills/effect-development/SKILL.md) illustrate
  public signatures. In `effect/ai/Skill`, the type `Frontmatter` derives
  from `typeof Frontmatter.Type`. See [Schema boundaries](schema-boundaries.md) and
  [Services and layers](services-and-layers.md) for validation and ownership.
- [Direct and piped PathFilter tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/PathFilter.test.ts) and [Option inference and narrowing tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Option.tst.ts) check different parts of the
  [testing contract](testing.md).
- [AXM extension content entry point](https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/packages/core/extension-content/src/index.ts) and [AXM skill metadata consumer test](https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/packages/core/extension-content/src/content/external-metadata-is-descriptive.spec.ts) illustrate named
  exports and a caller that depends on the public boundary.

[^module]: Effect 4.2.1 PathFilter module.
[^skill]: Effect 4.2.1 Skill.Frontmatter declarations.
[^accessor]: Effect 4.2.1 HttpClient.get and HttpClient.HttpClient.
[^options]: Effect 4.2.1 contributor guidance for options.
[^dual]: Effect 4.2.1 Function.dual and PathFilter.match.
[^exports]: Effect 4.2.1 module index and package export map.
[^calls]: Effect 4.2.1 PathFilter runtime tests and Option type tests.
