---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/quiet-preserves-machine-diagnostics.requirement.spec.md#quiet-machine-output-preserves-results-and-diagnostics"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Quiet machine output preserves results and diagnostics

## Statement

When quiet mode is used with machine output, AXM shall suppress progress events while preserving result documents and non-progress diagnostic events.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/quiet-preserves-machine-diagnostics`.

- [`cli/machine-progress-events-follow-the-lifecycle-schema`](<cli-machine-progress-events-follow-the-lifecycle-schema.requirement.spec-report.md>)

- [`apps/cli/help/topics/machine-output.md`](<../../apps/cli/help/topics/machine-output.md>)

- [`apps/cli/src/screen/screen-machine.test.ts`](<../../apps/cli/src/screen/screen-machine.test.ts>)

- [`apps/cli-e2e/src/quiet-machine-output.e2e.test.ts`](<../../apps/cli-e2e/src/quiet-machine-output.e2e.test.ts>)

## Evidence

Platform checks using decision-table, example (per-change).

The production machine screen over recording output streams is where progress suppression and diagnostic preservation are decided; the built-CLI rows over real result and diagnostic streams are bound evidence at apps/cli-e2e/src/quiet-machine-output.e2e.test.ts.

Only a real invocation shows the quiet flag spellings reaching the machine screen and the result and diagnostic streams a caller actually reads.

## Verification

- [Acceptance platform checks in quiet-preserves-machine-diagnostics.test.ts](<../../apps/cli/src/screen/quiet-preserves-machine-diagnostics.test.ts>)
- [Additional process checks in quiet-machine-output.e2e.test.ts](<../../apps/cli-e2e/src/quiet-machine-output.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/quiet-preserves-machine-diagnostics.requirement.spec.md#quiet-machine-output-preserves-results-and-diagnostics>)
