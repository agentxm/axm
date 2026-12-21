---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/ledger-width-relocates-values.requirement.spec.md#a-ledger-moves-a-value-it-cannot-lay-out-it-never-removes-one"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A ledger moves a value it cannot lay out; it never removes one

## Statement

When an operation ledger cannot lay a column out at the available width, each non-empty value of that column shall appear beneath its own row, so that no value present at a wider width is absent at a narrower one; a value marked as one a person copies shall appear whole, never cut, split, or hyphenated, on a line of its own where it does not fit beside its row.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/ledger-width-relocates-values`.

- [`cli/ascii-human-output-preserves-content`](<cli-ascii-human-output-preserves-content.requirement.spec-report.md>)

- [`cli/non-tty-output-is-plain-and-unpadded`](<cli-non-tty-output-is-plain-and-unpadded.requirement.spec-report.md>)

## Evidence

Memory checks using property, example (per-change).

The painter is a pure function from a document and a terminal width to lines, so the whole obligation is decided in memory.

## Verification

- [Memory checks in ledger-width-relocates-values.test.ts](<../../apps/cli/src/screen/ledger-width-relocates-values.test.ts>)

---

[View source](<../../specs/requirements/cli/ledger-width-relocates-values.requirement.spec.md#a-ledger-moves-a-value-it-cannot-lay-out-it-never-removes-one>)
