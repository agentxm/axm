---
type: Checklist
title: Schema boundaries
description: Evaluate whether external representations cross one explicit, validated boundary into trusted domain values.
tags: [effect, effect-v4, schema, decoding, encoding, validation, boundaries]
status: stable
sources:
  - id: effect-schema
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/01_effect/02_schema/10_schema-basics.ts
    title: Effect 4.1.0 schema basics
  - id: effect-schema-source
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/Schema.ts
    title: Effect 4.1.0 Schema source
  - id: effect-parser-policy
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/SchemaAST.ts
    title: Effect 4.1.0 Schema parse options
  - id: effect-parser-changes
    resource: https://github.com/Effect-TS/effect/blob/effect%404.0.0/packages/effect/CHANGELOG.md#L1285
    title: Effect 4.0.0 changelog, rc.113 Schema parsing changes
  - id: effect-yaml
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/encoding/Yaml.ts
    title: Effect 4.2.1 YAML parsing and encoding
  - id: effect-codegen
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Codegen.test.ts
    title: Effect 4.2.1 Code generation tests
  - id: effect-defaults
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/schema/Schema.test.ts
    title: Effect 4.2.1 Key decoding default tests
generated: { by: codex/gpt-6, at: 2026-12-12T03:39:03Z }
---

# Schema boundaries

- [ ] Treat network, storage, environment, form, and parsed JSON values as
  `unknown`; decode them at the first trusted boundary instead of casting.
  Handle the `Result` from `Yaml.parse` before schema decoding so syntax and
  validation errors stay distinct.[^effect-yaml]
- [ ] Keep types, defaults, and transformations in the schema that owns them.
  Follow [module API guidance](module-apis.md) when naming a schema and its
  inferred type. Check experimental `Codegen` against the runtime contract for
  recursive types and colliding names.[^effect-codegen]
- [ ] Choose whether to discard or reject unknown properties at the parsing
  operation or the contract that owns it; model retained extra fields in the
  schema.[^effect-parser-policy]
- [ ] Check declared fields are own properties before decoding when the boundary
  forbids inherited values.[^effect-parser-changes]
- [ ] Distinguish encoded values from domain values so wire or storage shapes
  do not leak into application logic.
- [ ] Construct invariant-bearing values through the schema's validated
  constructors; do not bypass them with assertions or object literals.
- [ ] Use the matching Effect-returning decoder when decoding belongs inside an
  Effect program, so `SchemaError` remains visible in the error channel.
- [ ] Preserve structured issue paths until the owning boundary translates a
  schema failure into domain or protocol vocabulary.
- [ ] Encode outbound values through the same schema relationship used at
  ingress rather than rebuilding payloads ad hoc.
- [ ] Test valid and invalid values and supported round trips. Distinguish
  missing keys from explicit `undefined`, `null`, and malformed values.
  `withDecodingDefaultKey` and `withDecodingDefaultTypeKey` apply defaults only
  to absent keys.[^effect-defaults]

## Resources

- [YAML parsing and encoding](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/encoding/Yaml.ts)
- [Code generation tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Codegen.test.ts)
- [Key decoding default tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/schema/Schema.test.ts)
- [Schema basics](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/01_effect/02_schema/10_schema-basics.ts)
- [Schema source](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/Schema.ts)
- [Schema parse options](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/SchemaAST.ts)
- [Schema parsing changes (rc.113 changelog)](https://github.com/Effect-TS/effect/blob/effect%404.0.0/packages/effect/CHANGELOG.md#L1285)

[^effect-parser-policy]: Effect Schema parse options.
[^effect-parser-changes]: Effect Schema parsing migration.

[^effect-yaml]: Effect 4.2.1 YAML parsing and encoding.

[^effect-codegen]: Effect 4.2.1 Code generation tests.

[^effect-defaults]: Effect 4.2.1 Key decoding default tests.
