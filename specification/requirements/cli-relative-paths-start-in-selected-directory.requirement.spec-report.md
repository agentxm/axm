---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/relative-paths-start-in-selected-directory.requirement.spec.md#relative-paths-start-in-the-selected-directory"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Relative paths start in the selected directory

## Statement

AXM shall resolve relative command paths and configured local sources from the selected workspace directory.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/relative-paths-start-in-selected-directory`.

- `apps/cli-e2e/src/directory.e2e.test.ts`

- [`apps/cli/help/topics/basic-usage.md`](<../../apps/cli/help/topics/basic-usage.md>)

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

## Evidence

Process checks using example, decision-table (per-change).

The built CLI parses global arguments and selects its execution directory before composing workspace services; a real process establishes the selected filesystem boundary.

## Verification

- [Process checks in relative-paths-start-in-selected-directory.e2e.test.ts](<../../apps/cli-e2e/src/relative-paths-start-in-selected-directory.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/relative-paths-start-in-selected-directory.requirement.spec.md#relative-paths-start-in-the-selected-directory>)
