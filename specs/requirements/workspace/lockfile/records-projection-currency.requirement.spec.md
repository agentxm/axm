---
type: requirement-spec
id: workspace_lockfile_records-projection-currency
verification:
  - name: "Platform checks in records-projection-currency.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/records-projection-currency.test.ts
---

# The lockfile records projection generation currency per unit

## Statement

AXM shall record, per projection kind, one contract number and one row per projection unit keyed by its scope-relative path, holding the input-only generation digest and the digest of the bytes AXM last wrote. Unit keys shall be written sorted and absolute or escaping keys shall be rejected. A contract change shall make every unrecorded-by-this-write unit of that kind stale by removing its generation while keeping its written-bytes digest, under staging and concurrent merging alike. Rows shall be staged only inside an accepted-resolution batch, and introducing then withdrawing a row shall restore the prior lockfile bytes exactly.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/lockfile/records-projection-currency`.

## Evidence

Platform checks using example, decision-table (per-change).

Row staging, snapshot merging and exact restoration are observable only through lockfile bytes and the accepted-resolution writer.
