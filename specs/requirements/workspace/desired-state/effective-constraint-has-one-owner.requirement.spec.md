---
type: requirement-spec
id: workspace_desired-state_effective-constraint-has-one-owner
verification:
  - name: "Memory checks in effective-constraint-has-one-owner.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/workspace/effective-constraint-has-one-owner.test.ts
---

# One effective constraint decides the version of every desired extension

## Statement

The desired state shall give each desired extension one effective constraint that intersects its direct declaration with the range of every Pack that requires it and names every contributor, shall judge a Registry version that no contributor constrains exactly as `*` judges it, and when no version satisfies that intersection it shall report one conflict naming every contributor rather than letting any contributor's range win.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/desired-state/effective-constraint-has-one-owner`.

- [`docs/architecture/workspace/invariants.md`](../../../../docs/architecture/workspace/invariants.md)

## Evidence

Memory checks using example (per-change).
