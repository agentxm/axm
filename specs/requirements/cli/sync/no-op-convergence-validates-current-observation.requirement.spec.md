---
type: requirement-spec
id: cli_sync_no-op-convergence-validates-current-observation
verification:
  - name: "Platform checks in no-op-convergence-validates-current-observation.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/no-op-convergence-validates-current-observation.test.ts
---

# Sync does not report convergence from stale workspace observations

## Statement

When a managed projection disappears, workspace settings change, or an owned aggregate changes during observation, sync shall not report a no-op based on the earlier observed state.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/no-op-convergence-validates-current-observation`.

- [`cli/sync/realizes-desired-state`](realizes-desired-state.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
