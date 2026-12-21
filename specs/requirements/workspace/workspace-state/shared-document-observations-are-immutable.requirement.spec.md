---
type: requirement-spec
id: workspace_workspace-state_shared-document-observations-are-immutable
verification:
  - name: "Platform checks in shared-document-observations-are-immutable.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/observed/shared-document-observations-are-immutable.test.ts
---

# Consumers cannot alter shared document observations

## Statement

A consumer's attempted mutation of shared decoded settings, accepted resolutions, or raw document evidence shall not change the values observed by another consumer of those document cells.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/workspace-state/shared-document-observations-are-immutable`.

## Evidence

Platform checks using example (per-change).

The production scoped cells read and decode real settings and lockfile bytes before independent consumers attempt mutations.
