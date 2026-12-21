---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/unusable-directories-fail-before-command.requirement.spec.md#unusable-directories-fail-before-the-command-runs"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unusable directories fail before the command runs

## Statement

When a selected directory is missing, is a file, or cannot be traversed, AXM shall report a usage failure before executing the command or changing workspace state.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/unusable-directories-fail-before-command`.

- `apps/cli-e2e/src/directory.e2e.test.ts`

- [`apps/cli/help/topics/basic-usage.md`](<../../apps/cli/help/topics/basic-usage.md>)

## Evidence

Process checks using example, decision-table (per-change).

The built CLI parses global arguments and selects its execution directory before composing workspace services; a real process establishes the selected filesystem boundary.

## Verification

- [Process checks in unusable-directories-fail-before-command.e2e.test.ts](<../../apps/cli-e2e/src/unusable-directories-fail-before-command.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/unusable-directories-fail-before-command.requirement.spec.md#unusable-directories-fail-before-the-command-runs>)
