---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/inventories-state-uniform-columns-once.requirement.spec.md#an-inventory-states-a-value-every-row-shares-once-in-its-summary"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An inventory states a value every row shares once, in its summary

## Statement

An inventory shall put its summary before its rows, whether grouped or flat. When every row of an inventory with two or more rows holds the same value in a column whose view states a shared form, the inventory shall omit that column from its table and shall state that form once in its summary, after the inventory's own facts and before what needs attention.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

A view may state no shared form for a value that goes without saying, such as observing nothing; the column still leaves the table.

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/inventories-state-uniform-columns-once`.

- [`cli/tables-keep-rows-scannable`](<cli-tables-keep-rows-scannable.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

An inventory document is a pure function of its rows and columns, so the whole obligation is decided in memory.

## Verification

- [Memory checks in inventories-state-uniform-columns-once.test.ts](<../../apps/cli/src/screen/inventories-state-uniform-columns-once.test.ts>)

---

[View source](<../../specs/requirements/cli/inventories-state-uniform-columns-once.requirement.spec.md#an-inventory-states-a-value-every-row-shares-once-in-its-summary>)
