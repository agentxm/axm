---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/interactions-retain-context-and-disposition.requirement.spec.md#interactions-retain-their-context-and-outcome"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Interactions retain their context and outcome

## Statement

AXM shall preserve review and required-action context, including proposed admissions under release-age exceptions, before interaction controls, append each accepted answer or cancellation and each wait's truthful disposition, and keep input and foreground ownership exclusive while other observed work advances or settles. When a multi-select is cancelled, AXM shall replace its controls, hints and validation messages with one muted line naming the question and stating that it was cancelled. In a migration review AXM shall mark the focused action with a pointer and a color accent when enabled, and show its full extension name whenever space permits alongside the heading, detail and keys. In normal interactive installs, AXM shall separate discovery, selection, review and outcome with one blank line between groups, keep keyboard hints beside their prompt, and align destination paths beneath the install summary.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/interactions-retain-context-and-disposition`.

- [`cli/output-preserves-committed-history`](<cli-output-preserves-committed-history.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in interactions-retain-context-and-disposition.test.ts](<../../apps/cli/src/screen/interactions-retain-context-and-disposition.test.ts>)

---

[View source](<../../specs/requirements/cli/interactions-retain-context-and-disposition.requirement.spec.md#interactions-retain-their-context-and-outcome>)
