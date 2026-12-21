---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/native-locations/copied-directory-ownership.requirement.spec.md#copied-projections-retire-only-the-entries-axm-can-still-prove-it-created"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Copied projections retire only the entries AXM can still prove it created

## Statement

When retiring a copied native projection, AXM shall require a valid creation receipt tied to the current directory identity, remove only unchanged receipt-listed files and empty unchanged receipt-listed directories, and preserve unowned additions, edits, replacements, and directories with absent or invalid receipts.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/native-locations/copied-directory-ownership`.

## Evidence

Platform checks using example (per-change).

Production copy ownership captures native directory identity and creation receipts; edits, replacements and retirement are observed against actual filesystem entries.

## Verification

- [Platform checks in copied-directory-ownership.test.ts](<../../packages/core/workspace-kernel/src/settlement/copied-directory-ownership.test.ts>)

---

[View source](<../../specs/requirements/workspace/native-locations/copied-directory-ownership.requirement.spec.md#copied-projections-retire-only-the-entries-axm-can-still-prove-it-created>)
