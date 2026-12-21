---
type: requirement-spec
id: cli_machine-errors-use-declared-codes
verification:
  - name: "Acceptance memory checks in machine-errors-use-declared-codes.test.ts"
    source: ../../../apps/cli/src/screen/machine-errors-use-declared-codes.test.ts
  - name: "Additional process checks in signal-interruption.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/signal-interruption.e2e.test.ts
---

# Machine error events use shared error codes and explicit interruption signals

## Statement

Every stderr error event shall carry type error, a message, and a code from the shared ErrorCode vocabulary or interrupted, with signal present if and only if the code is interrupted, limited to SIGINT or SIGTERM, and without a reason field.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/machine-errors-use-declared-codes`.

- [`cli/machine-errors-use-the-stable-envelope`](machine-errors-use-the-stable-envelope.requirement.spec.md)

## Evidence

Delivers a real signal to the built binary mid-read, so the stderr termination event with its declared code and the signal exit code are observed from outside the process rather than derived in memory.

Memory checks using contract, decision-table (per-change).
