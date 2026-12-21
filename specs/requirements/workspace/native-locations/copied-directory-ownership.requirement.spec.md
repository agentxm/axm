---
type: requirement-spec
id: workspace_native-locations_copied-directory-ownership
verification:
  - name: "Platform checks in copied-directory-ownership.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/settlement/copied-directory-ownership.test.ts
---

# Copied projections retire only the entries AXM can still prove it created

## Statement

When retiring a copied native projection, AXM shall require a valid creation receipt tied to the current directory identity, remove only unchanged receipt-listed files and empty unchanged receipt-listed directories, and preserve unowned additions, edits, replacements, and directories with absent or invalid receipts.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/native-locations/copied-directory-ownership`.

## Evidence

Platform checks using example (per-change).

Production copy ownership captures native directory identity and creation receipts; edits, replacements and retirement are observed against actual filesystem entries.
