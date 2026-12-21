---
type: requirement-spec
id: workspace_locations_resolution-cost-follows-path-depth
quality_attributes: [performance]
verification:
  - name: "Memory checks in resolution-cost-follows-path-depth.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/locations/resolution-cost-follows-path-depth.test.ts
---

# Native path inspection avoids unrelated ancestor entries

## Statement

When the selected filesystem provides authoritative canonical spelling, AXM shall resolve native paths without enumerating unrelated ancestor entries, bound repeated root resolutions to one per container identity capture, and obtain fresh observations on the next capture or admission.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Platform reach](../../../axm.system.spec.md#platform-reach)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/resolution-cost-follows-path-depth`.

## Evidence

Memory checks using example (per-change).
