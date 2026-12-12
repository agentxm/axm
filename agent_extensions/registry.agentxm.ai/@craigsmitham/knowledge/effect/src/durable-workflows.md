---
type: Checklist
title: Durable workflows
description: Check whether workflow execution IDs, activity retries, durable waits, and compensation remain correct after suspension or replay.
tags: [effect, effect-v4, workflow, activity, idempotency, replay, durableclock, suspension, compensation]
status: stable
sources:
  - id: workflow
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workflow/Workflow.ts
    title: Effect 4.2.1 execution identity and child linkage
  - id: replica
    resource: https://github.com/lucas-barake/effect-local/blob/4ad70672bb7e4d5199546b4f33845d3d5e8cca23/packages/local-sql/src/ReconciliationWorkflow.ts
    title: effect-local reconciliation identity
  - id: activity
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workflow/Activity.ts
    title: Effect 4.2.1 activity replay and scheduled retries
  - id: engine
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workflow/WorkflowEngine.ts
    title: Effect 4.2.1 engine and in-memory implementation
  - id: tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/workflow/WorkflowEngine.test.ts
    title: Effect 4.2.1 replay, interruption and compensation tests
  - id: types
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/workflow/Workflow.tst.ts
    title: Effect 4.2.1 scheduled retry type tests
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# Durable workflows

`effect/workflow` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Derive a stable execution ID from the workflow tag and idempotency key. Test
  both a repeated submission and two operations that must remain distinct across
  tenants or generations.[^workflow][^replica]
- [ ] Register the handler with an engine whose storage survives the required
  failure. Use `WorkflowEngine.layerMemory` to test within one
  process.[^engine][^tests]
- [ ] Keep replayed decisions deterministic. Put external work behind named
  activities with explicit result schemas and preserve names and decoders for
  executions already in progress.[^activity]
- [ ] Only completed activity results are memoized. Keep a durable wait outside the
  write activity when suspension could repeat a write.[^activity]
- [ ] For one logical write across attempts, check that the receiver honors a stable
  key such as `Activity.idempotencyKey` with a unique name and `includeAttempt` left
  off.[^activity]
- [ ] When `Activity.retry` has a `schedule`, use a stable, unique name. A bare
  activity defaults to its name. Pass `name` explicitly for a wrapped effect.
  Preserve retry decisions during replay.[^activity][^types]
- [ ] Distinguish returning an execution ID via `discard` from detaching a child. A
  detached call skips completion wakes and parent interruption linkage. An
  interrupted awaited child fails its parent with a defect.[^workflow]
- [ ] Register `withCompensation` on top-level workflow steps that need reversal on
  failure. It does not register inside nested activities. Test the external outcome
  after replay.[^workflow][^tests]
- [ ] Test recovery at the persistence boundary with the chosen engine. Resume after
  a durable wait and simulate a restart between an external success and recording its
  result.[^engine][^tests]

[^workflow]: [Effect 4.2.1 execution identity and child linkage](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workflow/Workflow.ts).

[^replica]: [effect-local reconciliation identity](https://github.com/lucas-barake/effect-local/blob/4ad70672bb7e4d5199546b4f33845d3d5e8cca23/packages/local-sql/src/ReconciliationWorkflow.ts).

[^activity]: [Effect 4.2.1 activity replay and scheduled retries](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workflow/Activity.ts).

[^engine]: [Effect 4.2.1 engine and in-memory implementation](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workflow/WorkflowEngine.ts).

[^tests]: [Effect 4.2.1 replay, interruption and compensation tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/workflow/WorkflowEngine.test.ts).

[^types]: [Effect 4.2.1 scheduled retry type tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/typetest/workflow/Workflow.tst.ts).
