---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/activity-reports-observed-work.requirement.spec.md#activity-describes-observed-work-without-inventing-progress"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Activity describes observed work without inventing progress

## Statement

AXM shall describe observed work, waits, retries and exceptions promptly, show actual Registry, Git and HTTP work during update, install and sync resolution and acquisition with throttled file counts when known, name a sole active child or count concurrent tasks, count only coherent groups without implying durable changes, and limit timed activity to slow work on eligible human terminals with bounded static samples or one transient line starting at 500 ms and redrawn at most eight times per second, at most one elapsed reminder per unmeasured task, comparisons only within an uninterrupted measurement and attempt, priority for questions and waits, and completed delivery before the result.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/activity-reports-observed-work`.

- [`cli/long-running-operations-emit-lifecycle-events`](<cli-long-running-operations-emit-lifecycle-events.requirement.spec-report.md>)

- [`cli/retried-work-names-the-attempt-in-flight`](<cli-retried-work-names-the-attempt-in-flight.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in activity-reports-observed-work.test.ts](<../../apps/cli/src/screen/activity-reports-observed-work.test.ts>)

---

[View source](<../../specs/requirements/cli/activity-reports-observed-work.requirement.spec.md#activity-describes-observed-work-without-inventing-progress>)
