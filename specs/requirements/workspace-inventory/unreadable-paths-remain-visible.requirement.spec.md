---
type: requirement-spec
id: workspace-inventory_unreadable-paths-remain-visible
verification:
  - name: "Memory checks in workspace-inventory-reports-unreadable-paths.test.ts"
    source: ../../../packages/core/workspace-kernel/src/workspace-state/observed/workspace-inventory-reports-unreadable-paths.test.ts
---

# Incomplete workspace observations identify unreadable paths

## Statement

When filesystem access prevents observing part of a workspace, its inventory shall retain healthy observations and report a diagnostic identifying the unreadable path.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace-inventory/unreadable-paths-remain-visible`.

## Evidence

Memory checks using decision-table, example (per-change).
