---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/lockfile/requires-immutable-identifiers.requirement.spec.md#lockfile-snapshots-name-immutable-objects-and-canonical-archive-digests"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lockfile snapshots name immutable objects and canonical archive digests

## Statement

AXM shall accept Git snapshot identifiers only as full lowercase SHA-1 or SHA-256 object IDs of matching widths and Registry archive integrity only as one canonical SHA-512 SRI token encoding 64 bytes. These constraints shall apply to reading and writing accepted resolutions; mutable Git intent remains a separate binding spec.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `workspace/lockfile/requires-immutable-identifiers`.

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in requires-immutable-identifiers.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/requires-immutable-identifiers.test.ts>)

---

[View source](<../../specs/requirements/workspace/lockfile/requires-immutable-identifiers.requirement.spec.md#lockfile-snapshots-name-immutable-objects-and-canonical-archive-digests>)
