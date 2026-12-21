---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/exit-codes-match-published-reference.requirement.spec.md#the-published-exit-code-reference-matches-the-runtime-exit-codes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The published exit-code reference matches the runtime exit codes

## Statement

The served exit-codes help topic shall list exactly the exit codes, their shared JSON error codes (blank for success and signals), and meanings the command line returns at runtime, with no missing, extra, or differing rows, machine-output help shall list all eleven blocking classes in schema order with their fixed exit or carried-cause mapping and identify human-required and external-blocked as live-wait classes, and an invocation the parser rejects, an apply stopped as approval required, or an operation terminated by a signal shall exit with the code whose published meaning names that outcome.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Knowledge access](<../goals.md#knowledge-access>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/exit-codes-match-published-reference`.

## Evidence

Platform checks using model, example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

## Verification

- [Platform checks in exit-codes-match-published-reference.test.ts](<../../apps/cli/src/cli-runtime/exit-codes-match-published-reference.test.ts>)

---

[View source](<../../specs/requirements/cli/exit-codes-match-published-reference.requirement.spec.md#the-published-exit-code-reference-matches-the-runtime-exit-codes>)
