---
type: requirement-spec
id: workspace_lockfile_requires-immutable-identifiers
verification:
  - name: "Memory checks in requires-immutable-identifiers.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/requires-immutable-identifiers.test.ts
---

# Lockfile snapshots name immutable objects and canonical archive digests

## Statement

AXM shall accept Git snapshot identifiers only as full lowercase SHA-1 or SHA-256 object IDs of matching widths and Registry archive integrity only as one canonical SHA-512 SRI token encoding 64 bytes. These constraints shall apply to reading and writing accepted resolutions; mutable Git intent remains a separate binding spec.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `workspace/lockfile/requires-immutable-identifiers`.

## Evidence

Memory checks using example, decision-table (per-change).
