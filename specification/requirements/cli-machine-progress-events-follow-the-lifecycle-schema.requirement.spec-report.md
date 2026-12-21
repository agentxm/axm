---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/machine-progress-events-follow-the-lifecycle-schema.requirement.spec.md#machine-progress-events-are-the-published-lifecycle-events-in-order-before-the-result"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Machine progress events are the published lifecycle events, in order, before the result

## Statement

When machine output mode is on and progress is enabled, every progress event written to standard error shall decode as one lifecycle event of the published schema whose sequence number strictly increases within its operation, the operation shall write exactly one settled event before its result document, read-only operations shall start in query mode and settle as completed, stderr shall use only the five published event types, served help shall list exactly the schema modes, phases, and settled outcomes in schema order, and a resolved unit that did not settle as planned shall carry the category and detail its producer settled with through that schema while a unit that settled as planned carries none.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/machine-progress-events-follow-the-lifecycle-schema`.

- [`cli/machine-errors-use-the-stable-envelope`](<cli-machine-errors-use-the-stable-envelope.requirement.spec-report.md>)

## Evidence

Platform checks using contract, example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

## Verification

- [Platform checks in machine-progress-events-follow-the-lifecycle-schema.test.ts](<../../apps/cli/src/screen/machine-progress-events-follow-the-lifecycle-schema.test.ts>)

---

[View source](<../../specs/requirements/cli/machine-progress-events-follow-the-lifecycle-schema.requirement.spec.md#machine-progress-events-are-the-published-lifecycle-events-in-order-before-the-result>)
