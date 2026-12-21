---
type: requirement-spec
id: cli_visibility_set_uses-explicit-intent-and-observed-revision
verification:
  - name: "Memory checks in set-uses-explicit-intent-and-observed-revision.test.ts"
    source: ../../../../../packages/core/workspace-features/src/publishing/visibility/set-uses-explicit-intent-and-observed-revision.test.ts
---

# Explicit visibility changes carry operator intent and the observed revision

## Statement

The visibility set command shall require established Registry visibility, submit the requested value as operator intent conditional on the observed revision, and report the acknowledged change without silently replacing a rejected precondition.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/visibility/set/uses-explicit-intent-and-observed-revision`.

- [`apps/cli/src/root/visibility/handler.ts`](../../../../../apps/cli/src/root/visibility/handler.ts)

- `AgentXM Registry API 0.1.0`

## Evidence

Memory checks using example, contract (per-change).

The explicit setter receives a recorded Registry HTTP port. Its environment contains no workspace location, readers or transaction authority.
