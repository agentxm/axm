---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/preview-is-pure.requirement.spec.md#sync-preview-describes-required-changes-without-applying-them"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync preview describes required changes without applying them

## Statement

When sync runs in preview mode against a workspace whose managed state has drifted from desired state, it shall report the reconciliation it would apply with a previewed outcome, including the physical native units and their authority, their configured consumers, aliases and proposed changes before first acquisition when source content is known, and shall not change settings, the lockfile, canonical content, or agent projections. Combining dependent work into one closure shall preserve those native unit details without multiplying shared physical units. Applying a prepared reconciliation under changed captured native routing inputs shall refuse the stale candidate without writes and require a fresh proposal for the new locations.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/sync/preview-is-pure`.

- [`cli/sync/realizes-desired-state`](<cli-sync-realizes-desired-state.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/sync/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/preview-is-pure.requirement.spec.md#sync-preview-describes-required-changes-without-applying-them>)
