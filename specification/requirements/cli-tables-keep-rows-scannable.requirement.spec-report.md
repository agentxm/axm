---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/tables-keep-rows-scannable.requirement.spec.md#a-read-only-table-keeps-each-row-on-one-line-before-it-keeps-an-extra-column"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A read-only table keeps each row on one line before it keeps an extra column

## Statement

When a read-only table does not fit the available width, it shall give up its optional columns before it wraps any cell, shall stack fields under the full name when required columns no longer fit, shall set its rows apart with a blank line whenever any row spans more than one line, and shall name the columns it hid on a line set apart from its rows that says how to see them with --verbose. Columns without values shall be omitted. Verbose output shall show every populated column at the same width.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

A name column's cells are identifiers a reader scans down, so a name split across lines reads as two rows.

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/tables-keep-rows-scannable`.

- [`cli/names-yield-width-last`](<cli-names-yield-width-last.requirement.spec-report.md>)

- [`cli/ascii-human-output-preserves-content`](<cli-ascii-human-output-preserves-content.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

Table layout is a pure function of a document and a terminal width, so the whole obligation is decided in memory.

## Verification

- [Memory checks in tables-keep-rows-scannable.test.ts](<../../apps/cli/src/screen/tables-keep-rows-scannable.test.ts>)

---

[View source](<../../specs/requirements/cli/tables-keep-rows-scannable.requirement.spec.md#a-read-only-table-keeps-each-row-on-one-line-before-it-keeps-an-extra-column>)
