---
type: requirement-spec
id: workspace_locations_captured-external-native-roots
verification:
  - name: "Platform checks in captured-external-native-roots.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/captured-external-native-roots.test.ts
---

# Explicit captured user roots grant bounded physical native authority

## Statement

A documented user native root captured outside the home directory shall permit its bounded native mutations and exact eligible withdrawal, while root retargeting, independent workspace claims, undeclared siblings, and missing ancestors beyond that root shall be refused; foreign entries and rollback identities shall be preserved.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/captured-external-native-roots`.

## Evidence

Platform checks using example, decision-table (per-change).

Real directories, aliases, and admitted transactions distinguish root selection from arbitrary filesystem authority.
