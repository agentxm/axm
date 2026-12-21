---
type: requirement-spec
id: cli_undeprecate_removes-guidance-at-the-observed-revision
verification:
  - name: "Memory checks in removes-guidance-at-the-observed-revision.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/deprecation/removes-guidance-at-the-observed-revision.test.ts
---

# Deprecation removal uses the observed revision

## Statement

The undeprecate command shall read the selected extension's deprecation revision, use that exact revision as the removal precondition, and report the Registry's acknowledged transition without silently replacing a rejected precondition.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/undeprecate/removes-guidance-at-the-observed-revision`.

- [`apps/cli/src/root/lifecycle/command.ts`](../../../../apps/cli/src/root/lifecycle/command.ts)

- `apps/cli/src/root/lifecycle/command.test.ts`

## Evidence

Memory checks using example, contract (per-change).
