---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/usage-errors-render-once.requirement.spec.md#usage-failures-show-a-synopsis-followed-by-one-error-block"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Usage failures show a synopsis followed by one error block

## Statement

A parser usage failure shall exit 2 with a command synopsis, full help invocation and one Usage error block in human output or one structured failure document with code usage in machine output.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/usage-errors-render-once`.

- [`cli/command-help-is-complete`](<cli-command-help-is-complete.requirement.spec-report.md>)

## Evidence

Process checks using example (per-change).

Duplicate rendering is observable across the built process stdout and stderr boundaries.

## Verification

- [Process checks in usage-errors-render-once.e2e.test.ts](<../../apps/cli-e2e/src/usage-errors-render-once.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/usage-errors-render-once.requirement.spec.md#usage-failures-show-a-synopsis-followed-by-one-error-block>)
