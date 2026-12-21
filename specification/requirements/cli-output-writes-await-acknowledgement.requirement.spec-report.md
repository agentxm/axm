---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/output-writes-await-acknowledgement.requirement.spec.md#output-writes-await-delivery-acknowledgement"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Output writes await delivery acknowledgement

## Statement

The CLI shall await native output acknowledgement before reporting a write as delivered, preserve delivery failures as typed failures without exposing output content, and release per-write listeners on completion or interruption while preserving interruption.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/output-writes-await-acknowledgement`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in output-writes-await-acknowledgement.test.ts](<../../apps/cli/src/screen/output-writes-await-acknowledgement.test.ts>)

---

[View source](<../../specs/requirements/cli/output-writes-await-acknowledgement.requirement.spec.md#output-writes-await-delivery-acknowledgement>)
