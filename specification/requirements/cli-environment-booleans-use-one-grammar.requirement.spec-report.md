---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/environment/booleans-use-one-grammar.requirement.spec.md#axm-onoff-environment-inputs-use-one-vocabulary"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# AXM on/off environment inputs use one vocabulary

## Statement

Every AXM on/off environment variable shall enable on exact 1 or true, disable on exact 0 or false, and use its documented default for any other value or absence. Standard environment inputs and multi-valued mode selectors retain their own vocabularies.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/environment/booleans-use-one-grammar`.

- [`cli/ascii-human-output-preserves-content`](<cli-ascii-human-output-preserves-content.requirement.spec-report.md>)

- [`cli/environment-disables-startup-update-check`](<cli-environment-disables-startup-update-check.requirement.spec-report.md>)

## Evidence

Memory checks using decision-table (per-change).

## Verification

- [Memory checks in environment-booleans-use-one-grammar.test.ts](<../../apps/cli/src/environment-booleans-use-one-grammar.test.ts>)

---

[View source](<../../specs/requirements/cli/environment/booleans-use-one-grammar.requirement.spec.md#axm-onoff-environment-inputs-use-one-vocabulary>)
