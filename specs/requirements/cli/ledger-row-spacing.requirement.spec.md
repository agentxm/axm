---
type: requirement-spec
id: cli_ledger-row-spacing
verification:
  - name: "Memory checks in ledger-row-spacing.test.ts"
    source: ../../../apps/cli/src/screen/ledger-row-spacing.test.ts
---

# A ledger groups each finding with its details and sets its totals apart

## Statement

A ledger shall leave one blank line before folded totals and between independent rows when either spans multiple lines, keeping consecutive single-line entries, nested pack members and each row's explanation together.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/ledger-row-spacing`.

- [`cli/ledger-width-relocates-values`](ledger-width-relocates-values.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

The rendered lines expose the spacing at each terminal width.
