---
type: requirement-spec
id: workspace_locations_settlement-protects-physical-boundaries-once
verification:
  - name: "Platform checks in settlement-protects-physical-boundaries-once.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/settlement/settlement-protects-physical-boundaries-once.test.ts
---

# Settlement protects each physical boundary and preserves foreign changes

## Statement

AXM shall restore a failed closure's physical preimages once, coalescing aliases and overlapping boundaries, only while each boundary still matches AXM's observed postimage, verifying file publications against the writer's intended whole bytes and pre-publication entry identity before recording them, and shall preserve divergent foreign state with recovery evidence.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/settlement-protects-physical-boundaries-once`.

## Evidence

Platform checks using example (per-change).

Real temporary files and aliases expose duplicate snapshots and foreign changes during failure restoration.
