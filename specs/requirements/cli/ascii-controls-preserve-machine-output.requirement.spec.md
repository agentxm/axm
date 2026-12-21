---
type: requirement-spec
id: cli_ascii-controls-preserve-machine-output
verification:
  - name: "Process checks in ascii-controls-preserve-machine-output.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/ascii-controls-preserve-machine-output.e2e.test.ts
---

# ASCII display controls leave machine documents unchanged

## Statement

When JSON output is selected, AXM shall leave result and diagnostic documents, apart from their per-invocation identity, unchanged by AXM_ASCII, TERM, LC_ALL, LC_CTYPE, and LANG display-symbol inputs.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/ascii-controls-preserve-machine-output`.

- [`apps/cli/help/topics/environment.md`](../../../apps/cli/help/topics/environment.md)

## Evidence

Process checks using decision-table, example (per-change).

The built CLI receives the actual environment inputs while producing a successful help-topic result and a Unicode-bearing help refusal on its real machine channels.

These examples compare one successful result and one expected failure; they do not claim every command, lifecycle-progress event, or runtime formatter is covered. To close this gap, add a distinct command or event example when source review identifies a display-symbol input reaching an uncovered machine producer.
