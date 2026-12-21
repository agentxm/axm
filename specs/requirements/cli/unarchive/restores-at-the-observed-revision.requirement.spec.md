---
type: requirement-spec
id: cli_unarchive_restores-at-the-observed-revision
verification:
  - name: "Memory checks in unarchives-at-the-observed-revision.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/archival/unarchives-at-the-observed-revision.test.ts
---

# Unarchive uses the observed revision

## Statement

The unarchive command shall read the selected extension's archival revision, use that exact revision as the removal precondition, and report either the acknowledged restoration or the Registry's rejected precondition without replaying the write.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/unarchive/restores-at-the-observed-revision`.

- [`apps/cli/src/root/lifecycle/command.ts`](../../../../apps/cli/src/root/lifecycle/command.ts)

- [`packages/core/workspace-features/src/publishing/lifecycle/archival.ts`](../../../../packages/core/workspace-features/src/publishing/lifecycle/archival.ts)

## Evidence

Memory checks using example, contract (per-change).
