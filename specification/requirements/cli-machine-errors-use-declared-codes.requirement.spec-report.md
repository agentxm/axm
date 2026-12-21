---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/machine-errors-use-declared-codes.requirement.spec.md#machine-error-events-use-shared-error-codes-and-explicit-interruption-signals"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Machine error events use shared error codes and explicit interruption signals

## Statement

Every stderr error event shall carry type error, a message, and a code from the shared ErrorCode vocabulary or interrupted, with signal present if and only if the code is interrupted, limited to SIGINT or SIGTERM, and without a reason field.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/machine-errors-use-declared-codes`.

- [`cli/machine-errors-use-the-stable-envelope`](<cli-machine-errors-use-the-stable-envelope.requirement.spec-report.md>)

## Evidence

Delivers a real signal to the built binary mid-read, so the stderr termination event with its declared code and the signal exit code are observed from outside the process rather than derived in memory.

Memory checks using contract, decision-table (per-change).

## Verification

- [Acceptance memory checks in machine-errors-use-declared-codes.test.ts](<../../apps/cli/src/screen/machine-errors-use-declared-codes.test.ts>)
- [Additional process checks in signal-interruption.e2e.test.ts](<../../apps/cli-e2e/src/signal-interruption.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/machine-errors-use-declared-codes.requirement.spec.md#machine-error-events-use-shared-error-codes-and-explicit-interruption-signals>)
