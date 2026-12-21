---
type: requirement-spec
id: workspace_workspace-state_read-phases-have-bounded-lifetimes
verification:
  - name: "Platform checks in read-phases-have-bounded-lifetimes.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/workspace/read-phases-have-bounded-lifetimes.test.ts
---

# Read reuse is bounded by the owning workspace phase

## Statement

Equivalent stable reads shall share document decoding and candidate evaluation within a phase; workspace, scope and source view shall retain distinct identities; tolerant lock status shall not replace strict read failures, and a new phase shall retry completed local failures; compatible nested calls shall join without upgrading a document-only phase to physical caching; success, failure, interruption, mutation and replacement shall retire the owning phase; a fresh verification shall not reactivate its parent; cancelling one waiter shall preserve surviving demand, abandoned work shall be retryable, and expired readers shall observe live state; logical pending resolutions shall not claim persisted lockfile validity.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/workspace-state/read-phases-have-bounded-lifetimes`.

## Evidence

Platform checks using example, decision-table (per-change).

Production phase composition and document cells read real files, while deferred manifest observations make cancellation and coalescing deterministic.
