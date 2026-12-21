---
type: requirement-spec
id: cli_quiet-preserves-machine-diagnostics
verification:
  - name: "Acceptance platform checks in quiet-preserves-machine-diagnostics.test.ts"
    source: ../../../apps/cli/src/screen/quiet-preserves-machine-diagnostics.test.ts
  - name: "Additional process checks in quiet-machine-output.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/quiet-machine-output.e2e.test.ts
---

# Quiet machine output preserves results and diagnostics

## Statement

When quiet mode is used with machine output, AXM shall suppress progress events while preserving result documents and non-progress diagnostic events.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/quiet-preserves-machine-diagnostics`.

- [`cli/machine-progress-events-follow-the-lifecycle-schema`](machine-progress-events-follow-the-lifecycle-schema.requirement.spec.md)

- [`apps/cli/help/topics/machine-output.md`](../../../apps/cli/help/topics/machine-output.md)

- [`apps/cli/src/screen/screen-machine.test.ts`](../../../apps/cli/src/screen/screen-machine.test.ts)

- [`apps/cli-e2e/src/quiet-machine-output.e2e.test.ts`](../../../apps/cli-e2e/src/quiet-machine-output.e2e.test.ts)

## Evidence

Platform checks using decision-table, example (per-change).

The production machine screen over recording output streams is where progress suppression and diagnostic preservation are decided; the built-CLI rows over real result and diagnostic streams are bound evidence at apps/cli-e2e/src/quiet-machine-output.e2e.test.ts.

Only a real invocation shows the quiet flag spellings reaching the machine screen and the result and diagnostic streams a caller actually reads.
