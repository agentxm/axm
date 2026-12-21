---
type: requirement-spec
id: cli_sync_preserves-configuration-and-resolutions
verification:
  - name: "Platform checks in preserves-configuration-and-resolutions.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/preserves-configuration-and-resolutions.test.ts
---

# Sync never changes configuration and never advances a satisfying resolution

## Statement

Sync shall preserve axm.json and authored manifests byte for byte, preserve satisfying accepted resolutions of still-desired extensions, restore missing acquired content only from the accepted identity even when newer content exists, and select every member of a configured Pack it recovers within that member's effective desired constraint so that a direct pin on a shared member holds; an incompatible accepted identity shall block until an explicit resolution transition is authorized, retiring an unreachable accepted record shall not count as advancing a resolution, and selected materializations shall report structured previous and proposed source/version, observed reason, and downgrade facts with unavailable versions and incomparable downgrades explicit rather than inferred from display labels.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Less setup drift](../../../jobs/align.job.spec.md#less-setup-drift)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/preserves-configuration-and-resolutions`.

- [`workspace/desired-state/effective-constraint-has-one-owner`](../../workspace/desired-state/effective-constraint-has-one-owner.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
