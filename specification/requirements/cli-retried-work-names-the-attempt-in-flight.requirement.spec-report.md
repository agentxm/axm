---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/retried-work-names-the-attempt-in-flight.requirement.spec.md#a-retried-unit-reports-which-attempt-is-in-flight-to-machines-and-to-people-alike"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A retried unit reports which attempt is in flight, to machines and to people alike

## Statement

When a producer retries a unit's work, the unit's progress events shall carry the attempt in flight and the attempt limit, a machine progress event shall carry both unchanged through the published lifecycle schema, and human output shall announce each later attempt once, omit stale measurements and the initial zero marker, and show only amounts observed on the current attempt without calling the first attempt a retry.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/retried-work-names-the-attempt-in-flight`.

- [`cli/machine-progress-events-follow-the-lifecycle-schema`](<cli-machine-progress-events-follow-the-lifecycle-schema.requirement.spec-report.md>)

- [`packages/supporting/registry-client/src/request-policy.test.ts`](<../../packages/supporting/registry-client/src/request-policy.test.ts>)

- [`packages/supporting/registry-client/src/remote-client.test.ts`](<../../packages/supporting/registry-client/src/remote-client.test.ts>)

- [`packages/core/workspace-kernel/src/operations/operation-events.test.ts`](<../../packages/core/workspace-kernel/src/operations/operation-events.test.ts>)

## Evidence

Memory checks using contract, example (per-change).

The attempt is stated by the producer on the published event; which work retries, and how often, belongs to each producer's request policy and is not decided here.

Examples drive the published schema, the projector, and the active presentation over an authored event log. A registry download that a transport failure actually retries is witnessed by ordinary tests in the registry client, not decided here. To close this gap, bind producer evidence here when a retrying producer's own attempt reporting is allocated its own obligation.

## Verification

- [Memory checks in retried-work-names-the-attempt-in-flight.test.ts](<../../apps/cli/src/screen/retried-work-names-the-attempt-in-flight.test.ts>)

---

[View source](<../../specs/requirements/cli/retried-work-names-the-attempt-in-flight.requirement.spec.md#a-retried-unit-reports-which-attempt-is-in-flight-to-machines-and-to-people-alike>)
