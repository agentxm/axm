---
type: Checklist
title: Iteration
description: Evaluate whether traversal, repetition, polling, retry, result shape, and concurrency match the operation's semantics.
tags: [effect, effect-v4, foreach, all, schedule, retry, repeat, polling, traversal, concurrency, ordering]
status: stable
sources:
  - id: effect
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts
    title: Effect 4.2.1 traversal, retry and repetition contracts
  - id: types
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Effect.tst.ts
    title: Effect 4.2.1 result shapes and bounded polling types
  - id: tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts
    title: Effect 4.2.1 failure, repetition and retry tests
  - id: schedule
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schedule.ts
    title: Effect 4.2.1 fixed and spaced recurrence
  - id: policy
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/supporting/registry-client/src/request-policy.ts
    title: AXM registry retry budgets at 3ba5726 (Effect 4.2.1)
generated: { by: codex/gpt-6, at: 2026-12-12T13:57:44Z }
---

# Iteration

- [ ] Keep pure collection transformations pure. For effectful traversal, match
  the result to the caller's needs, such as ordered values, a reduction,
  partitioned outcomes or discarded output.[^effect][^types]
- [ ] Choose a concurrency limit that respects downstream capacity.
  `Effect.forEach` defaults to sequential execution. Ordered results from a
  concurrent traversal do not guarantee ordered side effects.[^effect]
- [ ] Decide whether a failure should stop sibling work. To retain an outcome
  per input, consider `Effect.all` with `mode: "result"` for expected errors.
  Check [defects and interruption](error-modeling.md)
  separately.[^effect][^types]
- [ ] Match the trigger to the policy. `Effect.retry` responds to typed failure
  and `Effect.repeat` to success. Count the initial run separately from
  additional attempts allowed by `Schedule.recurs`.[^effect][^tests]
- [ ] For periodic work, choose a fixed cadence (`Schedule.fixed`) or a delay
  after completion (`Schedule.spaced`). Account for slow iterations and how
  polling stops.[^schedule]
- [ ] Retry only repeat-safe work for transient failures. Check the attempt
  budget, delay and jitter, and distinguish per-attempt timeouts from the total
  deadline.[^policy]
- [ ] Check what polling returns. Passing a schedule directly to
  `Effect.repeat` returns schedule output. With an options object and a stop
  condition, handle a count or schedule ending before the condition
  holds.[^types][^tests]
- [ ] Test empty input, partial failure, out-of-order completion, exhaustion
  and interruption during work or backoff. Assert started workers finish
  cleanup before the traversal returns.[^effect][^tests]

[^effect]: [Effect 4.2.1 traversal, retry and repetition contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts).
[^types]: [Effect 4.2.1 result shapes and bounded polling types](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/Effect.tst.ts).
[^tests]: [Effect 4.2.1 failure, repetition and retry tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts).
[^schedule]: [Effect 4.2.1 fixed and spaced recurrence](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Schedule.ts).
[^policy]: [AXM registry retry budgets at 3ba5726 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/supporting/registry-client/src/request-policy.ts).
