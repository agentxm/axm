---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/ledger-row-spacing.requirement.spec.md#a-ledger-groups-each-finding-with-its-details-and-sets-its-totals-apart"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A ledger groups each finding with its details and sets its totals apart

## Statement

A ledger shall leave one blank line before folded totals and between independent rows when either spans multiple lines, keeping consecutive single-line entries, nested pack members and each row's explanation together.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/ledger-row-spacing`.

- [`cli/ledger-width-relocates-values`](<cli-ledger-width-relocates-values.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

The rendered lines expose the spacing at each terminal width.

## Verification

- [Memory checks in ledger-row-spacing.test.ts](<../../apps/cli/src/screen/ledger-row-spacing.test.ts>)

---

[View source](<../../specs/requirements/cli/ledger-row-spacing.requirement.spec.md#a-ledger-groups-each-finding-with-its-details-and-sets-its-totals-apart>)
