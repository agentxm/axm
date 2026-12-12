---
type: Checklist
title: Schema boundaries
description: Evaluate whether external representations cross one explicit, validated boundary into trusted domain values.
tags: [effect, effect-v4, schema, decoding, encoding, validation, boundaries, defaults, schemaerror]
status: stable
sources:
  - id: effect-yaml
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/encoding/Yaml.ts
    title: Effect 4.2.1 YAML parser
  - id: effect-schema
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/02_schema/10_schema-basics.ts
    title: Effect 4.2.1 schema basics
  - id: effect-codegen
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Codegen.test.ts
    title: Effect 4.2.1 code generation tests
  - id: effect-parser-policy
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/SchemaAST.ts
    title: Effect 4.2.1 parse options
  - id: effect-schema-source
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schema.ts
    title: Effect 4.2.1 struct, constructor, and error contracts
  - id: effect-defaults
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/schema/Schema.test.ts
    title: Effect 4.2.1 decoding default and excess property tests
  - id: applied-schema
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-model/src/unstable/package-urls/companion-packages-use-a-supported-ecosystem.spec.ts
    title: AXM at 3ba5726 (Effect 4.2.1) package validation tests
generated: { by: codex/gpt-6, at: 2026-12-12T13:56:00Z }
---

# Schema boundaries

- [ ] Treat external inputs as `unknown` and decode them at the trust boundary.
  Keep syntax failures distinct from schema failures. For example, handle the
  `Result` from the unstable `Yaml.parse` before decoding.[^effect-yaml]
- [ ] Keep transformations and defaults with the schema that owns them.
  Distinguish `typeof S.Encoded` from `typeof S.Type` in
  [public APIs](module-apis.md).[^effect-schema]
- [ ] When using experimental `Codegen`, check generated schemas against the
  runtime contract for recursion and name collisions.[^effect-codegen]
- [ ] Decide how to handle extra properties. A struct normally drops them.
  Use `onExcessProperty: "error"` to reject extras. Model any additional
  fields the caller needs to retain.[^effect-parser-policy]
- [ ] Enforce own-property requirements before decoding. A declared struct
  field can come from the input's prototype even when the decoder rejects
  excess properties.[^effect-schema-source]
- [ ] Construct domain values with their invariants intact. Synchronous
  `S.make` can throw. Use `S.makeEffect` to handle construction issues as
  `SchemaIssue.Issue` values.[^effect-schema-source]
- [ ] For unknown inputs in Effect, use `Schema.decodeUnknownEffect`. Keep
  `SchemaError.issue` paths available until the boundary translates them
  into actionable domain or protocol errors.[^effect-schema][^effect-schema-source]
- [ ] Check which defaults run. Constructor defaults apply at construction.
  `withDecodingDefaultKey` supplies an encoded value for a missing key and
  `withDecodingDefaultTypeKey` supplies a decoded one. Neither replaces
  explicit `undefined`.[^effect-defaults]
- [ ] Encode outgoing values with the intended wire schema. Check both
  directions of each supported round trip, including deliberate normalization
  or omission of fields.[^effect-schema]
- [ ] Test valid inputs and failures at the field that matters. Distinguish
  missing keys, explicit `undefined`, `null`, and malformed values where the
  contract treats them differently.[^effect-defaults][^applied-schema]

[^effect-yaml]: [Effect 4.2.1 YAML parser](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/encoding/Yaml.ts).
[^effect-schema]: [Effect 4.2.1 schema basics](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/02_schema/10_schema-basics.ts).
[^effect-codegen]: [Effect 4.2.1 code generation tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Codegen.test.ts).
[^effect-parser-policy]: [Effect 4.2.1 parse options](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/SchemaAST.ts).
[^effect-schema-source]: [Effect 4.2.1 struct, constructor, and error contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schema.ts).
[^effect-defaults]: [Effect 4.2.1 decoding default and excess property tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/schema/Schema.test.ts).
[^applied-schema]: [AXM at 3ba5726 (Effect 4.2.1) package validation tests](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-model/src/unstable/package-urls/companion-packages-use-a-supported-ecosystem.spec.ts).
