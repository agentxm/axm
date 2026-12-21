---
type: requirement-spec
id: cli_sync_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/preview-is-pure.test.ts
---

# Sync preview describes required changes without applying them

## Statement

When sync runs in preview mode against a workspace whose managed state has drifted from desired state, it shall report the reconciliation it would apply with a previewed outcome, including the physical native units and their authority, their configured consumers, aliases and proposed changes before first acquisition when source content is known, and shall not change settings, the lockfile, canonical content, or agent projections. Combining dependent work into one closure shall preserve those native unit details without multiplying shared physical units. Applying a prepared reconciliation under changed captured native routing inputs shall refuse the stale candidate without writes and require a fresh proposal for the new locations.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/sync/preview-is-pure`.

- [`cli/sync/realizes-desired-state`](realizes-desired-state.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
