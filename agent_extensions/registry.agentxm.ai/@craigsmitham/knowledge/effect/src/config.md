---
type: Checklist
title: Config
description: Evaluate whether configuration is typed, validated, secret-safe, centralized, and replaceable in tests.
tags: [effect, effect-v4, config, environment, validation, redacted, secrets, configprovider, fallback]
status: stable
sources:
  - id: effect-provider
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ConfigProvider.ts
    title: Effect 4.2.1 default provider, paths, and fallback
  - id: effect-config
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Config.ts
    title: Effect 4.2.1 validation, defaults, records, and redaction
  - id: applied-config
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-kinds/src/skills/lifecycle/adapters/installation.test.ts
    title: AXM at 3ba5726 (Effect 4.2.1) source failure during release age evaluation
  - id: effect-env
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ConfigProvider.test.ts
    title: Effect 4.2.1 snapshot and empty input tests
  - id: effect-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Config.test.ts
    title: Effect 4.2.1 configuration failure and fallback tests
generated: { by: codex/gpt-6, at: 2026-12-12T13:56:00Z }
---

# Config

- [ ] Identify the source of each setting and centralize its lookup. Effect
  provides an environment-backed `ConfigProvider` by default. Supply another
  provider when the source or test requires it.[^effect-provider]
- [ ] Validate typed `Config` values before the work that depends on them.
  Check ranges, non-emptiness, formats, and cross-field constraints.[^effect-config]
- [ ] Decide where absence allows a default. A `Config.withDefault` around
  `Config.all` can replace the entire group when one required field is absent.
  Default individual fields to retain supplied siblings. Malformed input
  and provider failures still propagate.[^effect-config]
- [ ] Check fallback precedence across prefixes and nested paths.
  `ConfigProvider.orElse` falls back on missing paths. `Config.orElse`
  can also recover malformed data or a source failure. Keep unintended
  failures visible in startup diagnostics.[^effect-provider][^effect-config][^applied-config]
- [ ] Use `Config.Redacted` for secret strings. Unwrap only where the consuming
  API needs the value and check that error messages and logs never include
  the unwrapped input.[^effect-config]
- [ ] Choose when settings become fixed. `ConfigProvider.fromEnv()` snapshots
  the environment at first lookup. For an earlier capture, use
  `ConfigProvider.fromEnvRecord({ ...process.env })`.[^effect-env]
- [ ] Check empty input separately from malformed input. The environment
  provider treats empty strings as missing unless `preserveEmptyStrings`
  is enabled. For string-backed `Config.Record`, also check `trim` and
  `keepEmptyValues`.[^effect-env][^effect-config]
- [ ] Use a controlled provider to test valid, missing, malformed, defaulted,
  and secret values. Simulate an unavailable source and verify that the
  application follows the intended failure policy.[^effect-tests][^applied-config]

[^effect-provider]: [Effect 4.2.1 default provider, paths, and fallback](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ConfigProvider.ts).
[^effect-config]: [Effect 4.2.1 validation, defaults, records, and redaction](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Config.ts).
[^applied-config]: [AXM at 3ba5726 (Effect 4.2.1) source failure during release age evaluation](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-kinds/src/skills/lifecycle/adapters/installation.test.ts).
[^effect-env]: [Effect 4.2.1 snapshot and empty input tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ConfigProvider.test.ts).
[^effect-tests]: [Effect 4.2.1 configuration failure and fallback tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Config.test.ts).
