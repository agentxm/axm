---
type: Checklist
title: Error modeling
description: Evaluate whether expected failures, defects, interruption, recovery, and retry remain distinct and truthful.
tags: [effect, effect-v4, errors, cause, defects, interruption, retry, result, catchreason]
status: stable
sources:
  - id: effect-missing
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Context.test.ts
    title: Effect 4.2.1 missing service defect tests
  - id: effect-errors
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/04_errors/01_error-handling.ts
    title: Effect 4.2.1 tagged error examples
  - id: effect-handling
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts
    title: Effect 4.2.1 catchReason, catchTag, and result
  - id: applied-recovery
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Command/Build.ts
    title: Alchemy at 7a86cce (Effect 4.2.0) selective recovery for missing build output
  - id: effect-yield
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/migration/yieldable.md
    title: Effect 4.2.1 conversion from Result
  - id: effect-cause
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Cause.ts
    title: Effect 4.2.1 failure reasons
  - id: effect-mixed-causes
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts
    title: Effect 4.2.1 typed recovery with mixed causes
generated: { by: codex/gpt-6, at: 2026-12-12T13:54:51Z }
---

# Error modeling

- [ ] Distinguish expected failures in `E`, invariant violations as defects,
  and cancellation as interruption. For a missing service defect, use
  `Context.isServiceNotFoundError` and read its `key`.[^effect-missing]
- [ ] Give expected errors stable tags and the context a caller needs to
  decide, recover, or report. When the error crosses a wire, check the
  [schema contract](schema-boundaries.md).[^effect-errors]
- [ ] Translate [foreign failures](wrapping.md) and infrastructure errors at
  the boundary that owns the domain or protocol vocabulary. Retain useful
  causes without exposing sensitive inputs.
- [ ] Match the narrowest relevant failure. Use `Effect.catchTag` for a
  tagged error and `Effect.catchReason` for a specific nested reason. Check
  which other failures must propagate.[^effect-handling][^applied-recovery]
- [ ] Use `Effect.result` when typed outcomes should become data, such as
  per-item results. Convert a `Result` with `Effect.fromResult` before
  yielding it in `Effect.gen`.[^effect-handling][^effect-yield]
- [ ] Classify which failures are transient and safe to repeat. Check the
  [retry policy](iteration.md) against that classification and verify the
  outcome after exhaustion.
- [ ] When reporting or propagating a full cause, account for all entries in
  its flat `reasons` array. Multiple failures can arise from a failing
  operation and its finalizer.[^effect-cause]
- [ ] Test failure, defect, and interruption separately and in combination.
  In 4.2.1 a defect prevents typed recovery and can turn accompanying
  failures into defects. A failure alongside interruption can still enter
  recovery. Verify what survives a retry or fallback.[^effect-mixed-causes]

[^effect-missing]: [Effect 4.2.1 missing service defect tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Context.test.ts).
[^effect-errors]: [Effect 4.2.1 tagged error examples](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/04_errors/01_error-handling.ts).
[^effect-handling]: [Effect 4.2.1 catchReason, catchTag, and result](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts).
[^applied-recovery]: [Alchemy at 7a86cce (Effect 4.2.0) selective recovery for missing build output](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/alchemy/src/Command/Build.ts).
[^effect-yield]: [Effect 4.2.1 conversion from Result](https://github.com/Effect-TS/effect/blob/effect%404.2.1/migration/yieldable.md).
[^effect-cause]: [Effect 4.2.1 failure reasons](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Cause.ts).
[^effect-mixed-causes]: [Effect 4.2.1 typed recovery with mixed causes](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts).
