---
type: requirement-spec
id: cli_inventories-state-uniform-columns-once
verification:
  - name: "Memory checks in inventories-state-uniform-columns-once.test.ts"
    source: ../../../apps/cli/src/screen/inventories-state-uniform-columns-once.test.ts
---

# An inventory states a value every row shares once, in its summary

## Statement

An inventory shall put its summary before its rows, whether grouped or flat. When every row of an inventory with two or more rows holds the same value in a column whose view states a shared form, the inventory shall omit that column from its table and shall state that form once in its summary, after the inventory's own facts and before what needs attention.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

A view may state no shared form for a value that goes without saying, such as observing nothing; the column still leaves the table.

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/inventories-state-uniform-columns-once`.

- [`cli/tables-keep-rows-scannable`](tables-keep-rows-scannable.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

An inventory document is a pure function of its rows and columns, so the whole obligation is decided in memory.
