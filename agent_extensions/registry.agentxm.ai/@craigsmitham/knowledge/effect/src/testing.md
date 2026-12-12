---
type: Checklist
title: Testing
description: Evaluate whether Effect programs are tested deterministically through public services, controlled runtime inputs, and complete lifetime behavior.
tags: [effect, effect-v4, testing, vitest, testclock, layers, determinism]
status: stable
sources:
  - id: effect-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/09_testing/10_effect-tests.ts
    title: Effect 4.1.0 Effect tests
  - id: effect-layer-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/09_testing/20_layer-tests.ts
    title: Effect 4.1.0 layer tests
  - id: effect-testclock
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/src/testing/TestClock.ts
    title: Effect 4.1.4 TestClock source
  - id: effect-testclock-finalizers
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/test/TestClock.test.ts
    title: Effect 4.1.4 interruption masking during finalizer sleep
  - id: effect-arbitrary
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/ARBITRARY.md
    title: Effect 4.1.0 native Arbitrary guide
  - id: effect-arbitrary-migration
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/migration/schema.md#migrating-from-the-fast-check-bridge-to-native-arbitrary
    title: Effect 4.1.0 native Arbitrary migration
  - id: applied-opencode-harness
    resource: https://github.com/anomalyco/opencode/blob/432d870b02683d2e40e895ddc70d437189b25276/packages/core/test/lib/effect.ts
    title: opencode Bun test harness at 432d870 (Effect 4.0.1)
  - id: applied-opencode-coordination
    resource: https://github.com/anomalyco/opencode/blob/432d870b02683d2e40e895ddc70d437189b25276/packages/core/test/effect/keyed-mutex.test.ts
    title: opencode keyed mutex synchronization tests at 432d870 (Effect 4.0.1)
  - id: effect-console
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/TestConsole.test.ts
    title: Effect 4.2.1 Captured console parameters
  - id: effect-terminal
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestTerminal.ts
    title: Effect 4.2.1 TestTerminal input and output
  - id: types
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Option.tst.ts
    title: Effect 4.2.1 Option inference and narrowing tests
generated: { by: codex/gpt-6, at: 2026-12-12T03:39:03Z }
---

# Testing

- [ ] Use a harness that reports failed exits, owns test scopes and fibers,
  and supplies controlled services; prefer `@effect/vitest` in Vitest
  repositories. Verify a custom harness's failure, interruption, finalization,
  and clock behavior.[^effect-tests][^applied-opencode-harness]
- [ ] Substitute dependencies through the same service tags used in production
  rather than mocking private functions or module internals; explicitly replace
  network adapters when network access is outside the test contract and fail
  unexpected access through the transports used.[^applied-opencode-harness]
- [ ] Control time with `TestClock` for sleeps, retries, schedules, and
  deadlines; use live time only when the test explicitly requires it.
- [ ] Establish worker readiness and release points with explicit signals;
  assert observable outcomes after joining or interrupting workers instead of
  guessing readiness with sleeps or depending on scheduler
  order.[^applied-opencode-coordination]
- [ ] Make nondeterministic failures reproducible through controlled inputs or
  captured seeds and replay tokens; retain important failing inputs as explicit
  regression cases across generator upgrades.[^effect-arbitrary-migration]
- [ ] Exercise resource acquisition and finalization under success, expected
  failure, defect, and interruption. Include cleanup that sleeps on its first
  use of `TestClock`: request interruption without awaiting it, advance the
  clock, then await the worker's exit and assert that cleanup
  completed.[^effect-testclock-finalizers]
- [ ] Keep mutable test state scoped to one test or test layer and prevent
  background fibers from leaking across cases. Use [fiber
  diagnostics](structured-concurrency.md) to investigate workers that remain
  after cleanup.
- [ ] Assert public results, observable calls, and lifetimes. For
  [CLI](cli.md) tests, script input and inspect displayed text with
  `TestTerminal`. Check console parameters by level with `TestConsole` readers
  such as `warnLines`, `infoLines`, `debugLines`, and
  `traceLines`.[^effect-console][^effect-terminal]
- [ ] Test [public module APIs](module-apis.md) through supported imports.
  For overloaded operations, check runtime dispatch with optional arguments
  present and omitted. Use type tests to check inference and reject invalid
  calls in both direct and piped forms.[^types]
- [ ] Use property or table tests for schemas, error translation, concurrency
  limits, and other invariants with broad input spaces. Require an explicit
  pass. Exhausted generation and replay mismatches leave the property
  unverified.[^effect-arbitrary]

## Resources

- [Option inference and narrowing tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Option.tst.ts)
- [Captured console parameters](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/TestConsole.test.ts)
- [TestTerminal input and output](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestTerminal.ts)
- [Crypto service substitution with Layer.mock (replaces TestCrypto)](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/CHANGELOG.md#410)

- [Effect tests](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/09_testing/10_effect-tests.ts)
- [Layer tests](https://github.com/Effect-TS/effect/blob/effect%404.1.0/ai-docs/src/09_testing/20_layer-tests.ts)
- [TestClock source](https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/src/testing/TestClock.ts)
- [Interrupted-worker cleanup with a sleeping finalizer](https://github.com/Effect-TS/effect/blob/effect%404.1.4/packages/effect/test/TestClock.test.ts)
- [Native property testing](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/ARBITRARY.md)
- [Migration from the fast-check bridge](https://github.com/Effect-TS/effect/blob/effect%404.1.0/migration/schema.md#migrating-from-the-fast-check-bridge-to-native-arbitrary)
- [Schema test helpers](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/testing/TestSchema.ts)

[^effect-arbitrary-migration]: Effect native Arbitrary migration.
[^effect-arbitrary]: Effect native property testing guide.
[^effect-tests]: Effect-aware tests and test services.
[^effect-testclock-finalizers]: Effect interruption masking during finalizer sleep.

[^applied-opencode-harness]: [opencode Bun test harness at 432d870 (Effect 4.0.1)](https://github.com/anomalyco/opencode/blob/432d870b02683d2e40e895ddc70d437189b25276/packages/core/test/lib/effect.ts).

[^applied-opencode-coordination]: [opencode keyed mutex synchronization tests at 432d870 (Effect 4.0.1)](https://github.com/anomalyco/opencode/blob/432d870b02683d2e40e895ddc70d437189b25276/packages/core/test/effect/keyed-mutex.test.ts).

[^effect-console]: Effect 4.2.1 Captured console parameters.

[^effect-terminal]: Effect 4.2.1 TestTerminal input and output.

[^types]: Effect 4.2.1 Option inference and narrowing tests.
