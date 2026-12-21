---
type: requirement-spec
id: workspace_native-documents_share-complete-evidence
verification:
  - name: "Memory checks in native-documents-share-complete-evidence.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/locations/native-documents-share-complete-evidence.test.ts
---

# Native documents share complete evidence with explicit availability applicability

## Statement

A native result document shall represent each identical evidence record and ordered reader declaration once through resolvable result-local references, distinguish conflicting observations and operation phases at the same address, and preserve declared readers, configured consumers, policy, ownership proof, mechanism, state, and explicit availability observations while expressing a shared unverified declaration once with its exact reason and applicability. Actual observations and exceptions shall remain attached to their native evidence record.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/native-documents/share-complete-evidence`.

## Evidence

Memory checks using decision-table (per-change).
