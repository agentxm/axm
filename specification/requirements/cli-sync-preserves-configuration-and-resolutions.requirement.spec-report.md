---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/preserves-configuration-and-resolutions.requirement.spec.md#sync-never-changes-configuration-and-never-advances-a-satisfying-resolution"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync never changes configuration and never advances a satisfying resolution

## Statement

Sync shall preserve axm.json and authored manifests byte for byte, preserve satisfying accepted resolutions of still-desired extensions, restore missing acquired content only from the accepted identity even when newer content exists, and select every member of a configured Pack it recovers within that member's effective desired constraint so that a direct pin on a shared member holds; an incompatible accepted identity shall block until an explicit resolution transition is authorized, retiring an unreachable accepted record shall not count as advancing a resolution, and selected materializations shall report structured previous and proposed source/version, observed reason, and downgrade facts with unavailable versions and incomparable downgrades explicit rather than inferred from display labels.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Less setup drift](<../jobs/reproduce-a-working-setup.job.spec-report.md#less-setup-drift>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/preserves-configuration-and-resolutions`.

- [`workspace/desired-state/effective-constraint-has-one-owner`](<workspace-desired-state-effective-constraint-has-one-owner.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in preserves-configuration-and-resolutions.test.ts](<../../packages/core/workspace-features/src/sync/preserves-configuration-and-resolutions.test.ts>)

## Related specifications

**Feature**

- [Reconcile a workspace](<../features/reconcile-a-workspace.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/sync/preserves-configuration-and-resolutions.requirement.spec.md#sync-never-changes-configuration-and-never-advances-a-satisfying-resolution>)
