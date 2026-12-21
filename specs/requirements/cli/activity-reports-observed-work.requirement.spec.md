---
type: requirement-spec
id: cli_activity-reports-observed-work
verification:
  - name: "Memory checks in activity-reports-observed-work.test.ts"
    source: ../../../apps/cli/src/screen/activity-reports-observed-work.test.ts
---

# Activity describes observed work without inventing progress

## Statement

AXM shall describe observed work, waits, retries and exceptions promptly, show actual Registry, Git and HTTP work during update, install and sync resolution and acquisition with throttled file counts when known, name a sole active child or count concurrent tasks, count only coherent groups without implying durable changes, and limit timed activity to slow work on eligible human terminals with bounded static samples or one transient line starting at 500 ms and redrawn at most eight times per second, at most one elapsed reminder per unmeasured task, comparisons only within an uninterrupted measurement and attempt, priority for questions and waits, and completed delivery before the result.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/activity-reports-observed-work`.

- [`cli/long-running-operations-emit-lifecycle-events`](long-running-operations-emit-lifecycle-events.requirement.spec.md)

- [`cli/retried-work-names-the-attempt-in-flight`](retried-work-names-the-attempt-in-flight.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
