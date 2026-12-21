---
type: requirement-spec
id: workspace_locations_authorities-refuse-overlapping-physical-boundaries
verification:
  - name: "Process checks in authorities-refuse-overlapping-physical-boundaries.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/settlement/authorities-refuse-overlapping-physical-boundaries.test.ts
---

# Active workspace authorities refuse overlapping physical mutation boundaries

## Statement

Within a shared OS-principal coordination domain, AXM shall refuse a distinct active workspace authority before reading or mutating an overlapping physical boundary, including aliases and either parent/child admission order; retain exclusion through rollback; and allow unrelated boundaries to proceed independently.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/authorities-refuse-overlapping-physical-boundaries`.

## Evidence

Process checks using example (per-change).

Independent Node processes hold the published transaction and shared-file write boundary while another authority attempts a physically overlapping or independent write.
