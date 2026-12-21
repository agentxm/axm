---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/commands-use-selected-directory.requirement.spec.md#commands-use-the-selected-working-directory"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Commands use the selected working directory

## Statement

AXM shall execute workspace commands in the directory selected by --directory or -C, including when that selection is a symbolic link, and shall use the launch directory when no directory is selected. Suggested commands for unresolved local selections shall address the same working directory and extension type.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/commands-use-selected-directory`.

- `apps/cli-e2e/src/directory.e2e.test.ts`

- [`apps/cli/help/topics/basic-usage.md`](<../../apps/cli/help/topics/basic-usage.md>)

## Evidence

Process checks using example, decision-table (per-change).

The built CLI parses global arguments and selects its execution directory before composing workspace services; a real process establishes the selected filesystem boundary.

The assembled CLI parses root and typed selectors in the chosen directory, returns equal full documents, and reports completed-query process exits for a conflict and a partial batch containing an exact miss.

## Open questions

Should repeated or empty directory options be rejected or have an explicit selection policy?

## Verification

- [Acceptance process checks in commands-use-selected-directory.e2e.test.ts](<../../apps/cli-e2e/src/commands-use-selected-directory.e2e.test.ts>)
- [Additional process checks in local-inspection.e2e.test.ts](<../../apps/cli-e2e/src/local-inspection.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/commands-use-selected-directory.requirement.spec.md#commands-use-the-selected-working-directory>)
