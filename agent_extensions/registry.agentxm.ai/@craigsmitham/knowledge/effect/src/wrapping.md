---
type: Checklist
title: Wrapping foreign APIs
description: Evaluate whether synchronous, Promise, and callback APIs become truthful, cancellable, resource-safe Effect boundaries.
tags: [effect, effect-v4, promise, callback, interop, cancellation, adapter, abortsignal, trypromise]
status: stable
sources:
  - id: effect-source
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts
    title: Effect 4.2.1 interop constructors and signal arity
  - id: applied-adapter
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Runtime/TerminalNode.ts
    title: Alchemy at 7a86cce (Effect 4.2.0) terminal API adapter
  - id: effect-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts
    title: Effect 4.2.1 tryPromise and callback tests
  - id: applied-waiter
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Workers/InputGate.ts
    title: Alchemy at 7a86cce (Effect 4.2.0) interrupted waiter cleanup
  - id: effect-functions
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/01_basics/02_effect-fn.ts
    title: Effect 4.2.1 reusable Effect functions
generated: { by: codex/gpt-6, at: 2026-12-12T13:54:51Z }
---

# Wrapping foreign APIs

- [ ] Defer foreign calls until the effect runs. Use `Effect.try` or
  `Effect.tryPromise` for expected throws or rejections. With `Effect.sync`
  and `Effect.promise` those failures become defects.[^effect-source][^applied-adapter]
- [ ] Map expected failures to an [owned error](error-modeling.md) without
  throwing in the mapper. A throwing `catch` function produces a defect.
  Preserve partial success and timeout information that callers need.[^effect-tests]
- [ ] Check whether interruption cancels the operation or only stops waiting.
  Forward an available `AbortSignal`. Declare ordinary parameters such as
  `(signal) => …` or `(resume, signal) => …` because Effect uses function
  arity to decide whether to supply it.[^effect-source]
- [ ] Use `Effect.callback` for one completion. Later calls to `resume` are
  ignored. For an ongoing event source, consider a [stream](streams.md)
  with an explicit buffering policy.[^effect-source]
- [ ] Return a cleanup effect from callback registration when interruption
  must cancel the wait. Give any listener or handle that also needs cleanup
  after normal completion a [release path](resource-safety.md) covering
  every exit.[^effect-source][^applied-waiter]
- [ ] Keep vendor objects behind a [service](services-and-layers.md) when
  callers need substitution. Return an Effect that owns the work so callers
  can observe its completion and failures.
- [ ] For reusable generator adapters, use a named `Effect.fn` for a tracing
  span or `Effect.fnUntraced` when tracing adds little. A simple combinator
  or pure helper can stay an ordinary function.[^effect-functions]
- [ ] Exercise synchronous throw, asynchronous rejection, cancellation, and
  cleanup alongside success. Race a late callback against interruption and
  check that resources are released exactly once.[^effect-tests]

[^effect-source]: [Effect 4.2.1 interop constructors and signal arity](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts).
[^applied-adapter]: [Alchemy at 7a86cce (Effect 4.2.0) terminal API adapter](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Runtime/TerminalNode.ts).
[^effect-tests]: [Effect 4.2.1 tryPromise and callback tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts).
[^applied-waiter]: [Alchemy at 7a86cce (Effect 4.2.0) interrupted waiter cleanup](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Workers/InputGate.ts).
[^effect-functions]: [Effect 4.2.1 reusable Effect functions](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/01_basics/02_effect-fn.ts).
