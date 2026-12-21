---
type: requirement-spec
id: workspace_locations_identity-distinguishes-entry-and-referent
verification:
  - name: "Platform checks in identity-distinguishes-entry-and-referent.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/locations/identity-distinguishes-entry-and-referent.test.ts
---

# Physical location identity distinguishes an entry from its referent

## Statement

AXM shall coalesce aliases of one native entry while preserving distinct leaf links, attribute listings to the directory the native filesystem reads, recognize a linked axm.json as a foreign workspace marker only while its target exists, refuse physical escapes and conflicting workspace authorities before mutation, and prohibit overlapping source and output trees.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/identity-distinguishes-entry-and-referent`.

## Evidence

Platform checks using example (per-change).

Real temporary directories and links establish entry identity, containment, and independent workspace boundaries.
