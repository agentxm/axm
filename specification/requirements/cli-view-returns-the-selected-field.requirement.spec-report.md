---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/view/returns-the-selected-field.requirement.spec.md#view-can-return-one-selected-metadata-field"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# View can return one selected metadata field

## Statement

When a caller selects a supported extension metadata field, AXM shall return that field's bare value alone in its machine result; when the selected field is not a reportable field, or the extension carries no value for it, AXM shall refuse the request without emitting a successful result.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/returns-the-selected-field`.

- [`apps/cli/src/root/view/handler.ts`](<../../apps/cli/src/root/view/handler.ts>)

- [`cli/view/reports-missing-targets-and-fields`](<cli-view-reports-missing-targets-and-fields.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table, example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in returns-the-selected-field.test.ts](<../../apps/cli/src/root/view/returns-the-selected-field.test.ts>)

---

[View source](<../../specs/requirements/cli/view/returns-the-selected-field.requirement.spec.md#view-can-return-one-selected-metadata-field>)
