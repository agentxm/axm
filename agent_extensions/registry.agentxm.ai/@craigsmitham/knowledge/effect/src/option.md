---
type: Checklist
title: Option
description: Evaluate whether meaningful absence is modeled explicitly and translated cleanly at nullable boundaries.
tags: [effect, effect-v4, option, absence, nullable, schema, optional-fields, fromoption]
status: stable
sources:
  - id: effect-option-conversion
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts
    title: Effect 4.2.1 option and fromOption
  - id: effect-option
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Option.ts
    title: Effect 4.2.1 nullable inputs and matching
  - id: effect-schema
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schema.ts
    title: Effect 4.2.1 optional field codecs
  - id: applied-option
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Cli/DevOptions.ts
    title: Alchemy at 7a86cce (Effect 4.2.0) supervisor to child options
  - id: effect-yield
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/migration/yieldable.md
    title: Effect 4.2.1 Option and Result conversion
  - id: effect-array
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Array.ts
    title: Effect 4.2.1 getSomes
generated: { by: codex/gpt-6, at: 2026-12-12T13:54:51Z }
---

# Option

- [ ] Use `Option` for expected absence. Preserve a failure and its cause
  when callers need to know why the value is unavailable. In particular,
  `Effect.option` discards the typed error.[^effect-option-conversion]
- [ ] At a nullable boundary, choose which values mean absence.
  `Option.fromNullishOr` collapses both `null` and `undefined`. Use
  `fromNullOr` or `fromUndefinedOr` to retain the other value.[^effect-option]
- [ ] Match the [wire schema](schema-boundaries.md) to the contract.
  `Schema.OptionFromOptionalKey` maps a missing key to `None`, while
  `Schema.OptionFromOptional` also maps explicit `undefined` to `None`.
  Both omit the key when encoding `None`.[^effect-schema][^applied-option]
- [ ] Handle both `Some` and `None` with narrowing, matching, or combinators.
  Choose defaults where the domain can decide what absence means.[^effect-option]
- [ ] In `Effect.gen`, use `Effect.fromOption` when absence should fail.
  Supply an error factory when the default `NoSuchElementError` would hide
  the domain meaning. Direct `yield*` of an option belongs in `Option.gen`.[^effect-yield]
- [ ] Check which collection positions must survive. `Array.getSomes` drops
  absent entries and changes the correspondence with the input.[^effect-array]
- [ ] Test a present value, each supported form of absence, and malformed
  input separately. Include a valid falsy value if a truthiness check
  could discard it.

[^effect-option-conversion]: [Effect 4.2.1 option and fromOption](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts).
[^effect-option]: [Effect 4.2.1 nullable inputs and matching](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Option.ts).
[^effect-schema]: [Effect 4.2.1 optional field codecs](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schema.ts).
[^applied-option]: [Alchemy at 7a86cce (Effect 4.2.0) supervisor to child options](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Cli/DevOptions.ts).
[^effect-yield]: [Effect 4.2.1 Option and Result conversion](https://github.com/Effect-TS/effect/blob/effect%404.2.1/migration/yieldable.md).
[^effect-array]: [Effect 4.2.1 getSomes](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Array.ts).
