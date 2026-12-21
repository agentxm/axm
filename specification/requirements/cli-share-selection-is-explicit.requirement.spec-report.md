---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/share/selection-is-explicit.requirement.spec.md#share-selects-one-ecosystem-and-uses-the-global-execution-directory"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Share selects one ecosystem and uses the global execution directory

## Statement

Share and discover shall take no directory positional, and share shall expose one optional, nonrepeatable --ecosystem choice over supported package metadata ecosystems. Both routes shall use the execution directory selected by global -C.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/share/selection-is-explicit`.

- [`cli/commands-use-selected-directory`](<cli-commands-use-selected-directory.requirement.spec-report.md>)

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in selection-is-explicit.test.ts](<../../apps/cli/src/root/share/selection-is-explicit.test.ts>)

---

[View source](<../../specs/requirements/cli/share/selection-is-explicit.requirement.spec.md#share-selects-one-ecosystem-and-uses-the-global-execution-directory>)
