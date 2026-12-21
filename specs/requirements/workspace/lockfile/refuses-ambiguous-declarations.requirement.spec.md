---
type: requirement-spec
id: workspace_lockfile_refuses-ambiguous-declarations
verification:
  - name: "Memory checks in refuses-ambiguous-declarations.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/refuses-ambiguous-declarations.test.ts
---

# Accepted lockfile declarations cannot disappear through key collisions

## Statement

AXM shall reject duplicate dependency names within a retained Pack and invalid local binding names before normalization. Every accepted binding and projection unit shall remain an own entry through decoding and encoding, including valid names that coincide with JavaScript prototype properties.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/lockfile/refuses-ambiguous-declarations`.

## Evidence

Memory checks using example, decision-table (per-change).
