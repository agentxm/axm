---
type: requirement-spec
id: cli_ledger-width-relocates-values
verification:
  - name: "Memory checks in ledger-width-relocates-values.test.ts"
    source: ../../../apps/cli/src/screen/ledger-width-relocates-values.test.ts
---

# A ledger moves a value it cannot lay out; it never removes one

## Statement

When an operation ledger cannot lay a column out at the available width, each non-empty value of that column shall appear beneath its own row, so that no value present at a wider width is absent at a narrower one; a value marked as one a person copies shall appear whole, never cut, split, or hyphenated, on a line of its own where it does not fit beside its row.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/ledger-width-relocates-values`.

- [`cli/ascii-human-output-preserves-content`](ascii-human-output-preserves-content.requirement.spec.md)

- [`cli/non-tty-output-is-plain-and-unpadded`](non-tty-output-is-plain-and-unpadded.requirement.spec.md)

## Evidence

Memory checks using property, example (per-change).

The painter is a pure function from a document and a terminal width to lines, so the whole obligation is decided in memory.
