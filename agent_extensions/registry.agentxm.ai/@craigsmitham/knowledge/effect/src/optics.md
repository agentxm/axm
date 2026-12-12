---
type: Checklist
title: Optics
description: Evaluate whether reusable immutable focus operations are lawful, appropriately strong, and clearer than direct updates.
tags: [effect, effect-v4, optic, immutable-update, optional, union, lens, prism, traversal]
status: stable
sources:
  - id: applied-optic
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/examples/cloudflare-domain/packages/domain/src/Account/Account.aggregate.ts
    title: Alchemy at 7a86cce (Effect 4.2.0) account example using a tagged focus
  - id: effect-optic
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Optic.ts
    title: Effect 4.2.1 optic models and operations
  - id: effect-optic-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Optic.test.ts
    title: Effect 4.2.1 replacement failures and traversal tests
  - id: effect-schema
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schema.ts
    title: Effect 4.2.1 toIso and toCodecIso
  - id: effect-iso-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/schema/toIso.test.ts
    title: Effect 4.2.1 schema class reconstruction
generated: { by: codex/gpt-6, at: 2026-12-12T13:54:51Z }
---

# Optics

- [ ] Use an optic when naming a nested field, union case, or collection
  focus makes the update easier to understand. Keep a direct immutable
  transformation when it expresses the decision more clearly.[^applied-optic]
- [ ] Match the optic to its guarantees. A lens always reads a focus, a prism
  can construct the selected variant, an optional focus can miss, and a
  traversal can select many values. An isomorphism must round-trip in both
  directions.[^effect-optic]
- [ ] Decide whether a miss may leave the source unchanged. A failed optional
  `replace` or `modify` can look like success. Use `getResult` or
  `replaceResult` when callers need to observe the issue.[^effect-optic][^effect-optic-tests]
- [ ] Check that updating the focus preserves unrelated fields and leaves
  the original value intact. A key update that tries to clone a class
  instance can throw.[^effect-optic-tests]
- [ ] For a schema class, use `Schema.toIso` only when conversion is synchronous
  and reliable. Use `Schema.toCodecIso` with an effectful parser when failure
  or required services must remain visible.[^effect-schema][^effect-iso-tests]
- [ ] Verify read-after-write and write-back laws where applicable. Exercise
  missing keys, non-matching variants, and traversals with zero or multiple
  matches. Check replacement length against the selected count.[^effect-optic-tests]

[^applied-optic]: [Alchemy at 7a86cce (Effect 4.2.0) account example using a tagged focus](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/examples/cloudflare-domain/packages/domain/src/Account/Account.aggregate.ts).
[^effect-optic]: [Effect 4.2.1 optic models and operations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Optic.ts).
[^effect-optic-tests]: [Effect 4.2.1 replacement failures and traversal tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Optic.test.ts).
[^effect-schema]: [Effect 4.2.1 toIso and toCodecIso](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schema.ts).
[^effect-iso-tests]: [Effect 4.2.1 schema class reconstruction](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/schema/toIso.test.ts).
