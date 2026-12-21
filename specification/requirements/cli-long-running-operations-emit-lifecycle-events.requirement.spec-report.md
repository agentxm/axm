---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/long-running-operations-emit-lifecycle-events.requirement.spec.md#a-plan-family-operation-publishes-its-lifecycle-as-typed-events"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A plan-family operation publishes its lifecycle as typed events

## Statement

A plan-family operation shall publish an operation-started event, a phase-started event for each phase it enters, a unit-started and a unit-resolved event for every unit it attempts with its reviewed proposal on settlement, and exactly one settled event whose outcome equals the outcome of its result document; a unit it resolves as failed shall state on that event the category and detail its producer settled with, and a unit that settled as planned shall state none.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/long-running-operations-emit-lifecycle-events`.

- [`cli/machine-progress-events-follow-the-lifecycle-schema`](<cli-machine-progress-events-follow-the-lifecycle-schema.requirement.spec-report.md>)

## Evidence

Memory checks using contract, example (per-change).

The lifecycle is published by the operation itself; the transport that encodes it for automation is owned separately by cli/machine-progress-events-follow-the-lifecycle-schema.

The redaction example drives the shared credential-shape redaction the producer applies. Exact secret values harvested at a structured error boundary are redacted by the CLI envelope, which `cli/errors-do-not-disclose-credentials` owns. To close this gap, bind envelope evidence here if a producer is ever given the boundary's harvested secrets.

## Verification

- [Memory checks in long-running-operations-emit-lifecycle-events.test.ts](<../../packages/core/workspace-kernel/src/planning/plan/long-running-operations-emit-lifecycle-events.test.ts>)

---

[View source](<../../specs/requirements/cli/long-running-operations-emit-lifecycle-events.requirement.spec.md#a-plan-family-operation-publishes-its-lifecycle-as-typed-events>)
