---
type: requirement-spec
id: cli_machine-progress-events-follow-the-lifecycle-schema
verification:
  - name: "Platform checks in machine-progress-events-follow-the-lifecycle-schema.test.ts"
    source: ../../../apps/cli/src/screen/machine-progress-events-follow-the-lifecycle-schema.test.ts
---

# Machine progress events are the published lifecycle events, in order, before the result

## Statement

When machine output mode is on and progress is enabled, every progress event written to standard error shall decode as one lifecycle event of the published schema whose sequence number strictly increases within its operation, the operation shall write exactly one settled event before its result document, read-only operations shall start in query mode and settle as completed, stderr shall use only the five published event types, served help shall list exactly the schema modes, phases, and settled outcomes in schema order, and a resolved unit that did not settle as planned shall carry the category and detail its producer settled with through that schema while a unit that settled as planned carries none.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/machine-progress-events-follow-the-lifecycle-schema`.

- [`cli/machine-errors-use-the-stable-envelope`](machine-errors-use-the-stable-envelope.requirement.spec.md)

## Evidence

Platform checks using contract, example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
