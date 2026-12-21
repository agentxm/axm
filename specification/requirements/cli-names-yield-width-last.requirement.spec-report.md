---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/names-yield-width-last.requirement.spec.md#a-ledger-preserves-full-names-at-every-width"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A ledger preserves full names at every width

## Statement

A ledger shall preserve the complete identity of each extension, including its publisher, and move the other fields below the name when the row cannot fit.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/names-yield-width-last`.

- [`cli/ledger-width-relocates-values`](<cli-ledger-width-relocates-values.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

Layout is a pure function of a document and a terminal width, so the whole obligation is decided in memory.

## Verification

- [Memory checks in names-yield-width-last.test.ts](<../../apps/cli/src/screen/names-yield-width-last.test.ts>)

---

[View source](<../../specs/requirements/cli/names-yield-width-last.requirement.spec.md#a-ledger-preserves-full-names-at-every-width>)
