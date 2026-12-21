---
type: requirement-spec
id: cli_check_local-materialization-does-not-acquire
verification:
  - name: "Platform checks in local-materialization-does-not-acquire.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/local-materialization-does-not-acquire.test.ts
---

# Local materialization assessment does not acquire missing content

## Statement

Local materialization assessment shall retain unavailable selected source evidence as unassessed without fetching content or applying planned changes, and a subsequent invocation shall observe newly available local content.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/local-materialization-does-not-acquire`.

## Evidence

Platform checks using example (per-change).

Production planning reads a native temporary workspace; independent file snapshots establish preservation and a source-provider guard refuses acquisition. This does not establish whole-process network silence.
