---
type: Checklist
title: Testing
description: Evaluate whether Effect programs are tested deterministically through public services, controlled runtime inputs, and complete lifetime behavior.
tags: [effect, effect-v4, vitest, testclock, layers, determinism, testconsole, testterminal, arbitrary, property-testing, buildpertest]
status: stable
sources:
  - id: vitest
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/vitest/src/index.ts
    title: Effect 4.2.1 Vitest harness and per-test layer options
  - id: harness
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/test/lib/effect.ts
    title: opencode Bun harness and transport substitution at ea5c269 (Effect 4.1.0)
  - id: clock
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestClock.ts
    title: Effect 4.2.1 test clock operations
  - id: mutex
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/test/effect/keyed-mutex.test.ts
    title: opencode worker coordination tests at ea5c269 (Effect 4.1.0)
  - id: finalizer
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/TestClock.test.ts
    title: Effect 4.2.1 sleeping finalizer and interruption tests
  - id: terminal
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestTerminal.ts
    title: Effect 4.2.1 scripted terminal input and exhaustion
  - id: console
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestConsole.ts
    title: Effect 4.2.1 Effect console capture and readers
  - id: types
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Option.tst.ts
    title: Effect 4.2.1 Option inference and narrowing tests
  - id: arbitrary
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/ARBITRARY.md
    title: Effect 4.2.1 native property testing and replay
  - id: migration
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/migration/schema.md#migrating-from-the-fast-check-bridge-to-native-arbitrary
    title: Effect 4.2.1 native Arbitrary migration
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:13Z }
---

# Testing

- [ ] Choose a harness that reports failed exits and owns test scopes and
  fibers. In `@effect/vitest`, `it.effect` supplies test clock and console
  services while `it.live` uses live services. Verify custom harnesses under
  failure and interruption.[^vitest][^harness]
- [ ] Substitute dependencies through production service keys. When a test must
  stay offline, replace the actual transports and fail on unexpected access,
  including calls whose errors the application catches.[^harness]
- [ ] Control sleeps, retries, schedules and deadlines with `TestClock`.
  Advance simulated time after the relevant work starts. Reserve live time for
  behavior that depends on it.[^clock]
- [ ] Signal readiness and release explicitly. Join or interrupt workers and
  assert observable outcomes. A sleep or scheduler yield alone cannot prove a
  worker reached a particular state.[^mutex]
- [ ] Exercise acquisition and cleanup under success, typed failure, defect and
  interruption. If cleanup sleeps on its first use of `TestClock`, request
  interruption without awaiting it, let cleanup start, advance time, then await
  exit and assert completion.[^finalizer]
- [ ] Isolate mutable fixtures. In `@effect/vitest`, `layer` shares one build
  per block by default. Use `buildPerTest: true` when services must be fresh
  and check that enclosing shared layers cannot leak state. Inspect [leftover
  fibers](structured-concurrency.md) after cleanup.[^vitest]
- [ ] For [CLI](cli.md) tests, use unstable `TestTerminal` for scripted input
  and displayed text. Check that an exhausted finite script produces
  `Terminal.QuitError` if a prompt still needs input.[^terminal]
- [ ] Use unstable `TestConsole` readers such as `warnLines` to inspect
  arguments passed to the Effect console by level. Verify the code actually
  uses that service, since global console calls bypass it.[^console]
- [ ] Test [module APIs](module-apis.md) through supported imports. Exercise
  optional arguments, direct and piped calls, and verify inference and rejected
  inputs with type tests.[^types]
- [ ] Use tables or properties for invariants with many inputs. For native
  `Arbitrary` checks, distinguish `Passed` from `Exhausted` and
  `ReplayMismatch`. Record seeds and replay tokens, and keep important
  counterexamples as regression inputs because this unstable API can change
  across releases.[^arbitrary][^migration]

[^vitest]: [Effect 4.2.1 Vitest harness and per-test layer options](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/vitest/src/index.ts).
[^harness]: [opencode Bun harness and transport substitution at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/test/lib/effect.ts).
[^clock]: [Effect 4.2.1 test clock operations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestClock.ts).
[^mutex]: [opencode worker coordination tests at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/test/effect/keyed-mutex.test.ts).
[^finalizer]: [Effect 4.2.1 sleeping finalizer and interruption tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/TestClock.test.ts).
[^terminal]: [Effect 4.2.1 scripted terminal input and exhaustion](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestTerminal.ts).
[^console]: [Effect 4.2.1 Effect console capture and readers](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/testing/TestConsole.ts).
[^types]: [Effect 4.2.1 Option inference and narrowing tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Option.tst.ts).
[^arbitrary]: [Effect 4.2.1 native property testing and replay](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/ARBITRARY.md).
[^migration]: [Effect 4.2.1 native Arbitrary migration](https://github.com/Effect-TS/effect/blob/effect%404.2.1/migration/schema.md#migrating-from-the-fast-check-bridge-to-native-arbitrary).
