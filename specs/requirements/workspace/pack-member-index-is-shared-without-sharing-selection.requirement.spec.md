---
type: requirement-spec
id: workspace_pack-member-index-is-shared-without-sharing-selection
verification:
  - name: "Platform checks in shared-pack-index-lookup.test.ts"
    source: ../../../packages/core/workspace-kernel/src/sources/providers/registry/shared-pack-index-lookup.test.ts
---

# Shared pack members read metadata once while each constraint selects independently

## Statement

During one pack-planning phase, concurrent lookups for the same Registry member shall share one index read while preserving each pack's own version and release-age selection, and a failed read shall be retried rather than retained as a successful observation.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/pack-member-index-is-shared-without-sharing-selection`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Platform checks using example (per-change).

A controlled Registry provider and blocked index lookup expose in-flight sharing and independent policy decisions under two incoming constraints.
