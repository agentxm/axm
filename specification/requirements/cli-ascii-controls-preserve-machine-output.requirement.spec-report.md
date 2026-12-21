---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/ascii-controls-preserve-machine-output.requirement.spec.md#ascii-display-controls-leave-machine-documents-unchanged"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# ASCII display controls leave machine documents unchanged

## Statement

When JSON output is selected, AXM shall leave result and diagnostic documents, apart from their per-invocation identity, unchanged by AXM_ASCII, TERM, LC_ALL, LC_CTYPE, and LANG display-symbol inputs.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/ascii-controls-preserve-machine-output`.

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

## Evidence

Process checks using decision-table, example (per-change).

The built CLI receives the actual environment inputs while producing a successful help-topic result and a Unicode-bearing help refusal on its real machine channels.

These examples compare one successful result and one expected failure; they do not claim every command, lifecycle-progress event, or runtime formatter is covered. To close this gap, add a distinct command or event example when source review identifies a display-symbol input reaching an uncovered machine producer.

## Verification

- [Process checks in ascii-controls-preserve-machine-output.e2e.test.ts](<../../apps/cli-e2e/src/ascii-controls-preserve-machine-output.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/ascii-controls-preserve-machine-output.requirement.spec.md#ascii-display-controls-leave-machine-documents-unchanged>)
