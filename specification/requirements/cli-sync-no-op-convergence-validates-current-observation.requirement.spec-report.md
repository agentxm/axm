---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/no-op-convergence-validates-current-observation.requirement.spec.md#sync-does-not-report-convergence-from-stale-workspace-observations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync does not report convergence from stale workspace observations

## Statement

When a managed projection disappears, workspace settings change, or an owned aggregate changes during observation, sync shall not report a no-op based on the earlier observed state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/no-op-convergence-validates-current-observation`.

- [`cli/sync/realizes-desired-state`](<cli-sync-realizes-desired-state.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in no-op-convergence-validates-current-observation.test.ts](<../../packages/core/workspace-features/src/sync/no-op-convergence-validates-current-observation.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/no-op-convergence-validates-current-observation.requirement.spec.md#sync-does-not-report-convergence-from-stale-workspace-observations>)
