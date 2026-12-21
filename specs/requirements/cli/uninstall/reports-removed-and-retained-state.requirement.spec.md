---
type: requirement-spec
id: cli_uninstall_reports-removed-and-retained-state
verification:
  - name: "Platform checks in reports-removed-and-retained-state.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/uninstall/reports-removed-and-retained-state.test.ts
---

# Uninstall reports exact removed and retained state

## Statement

Uninstall preview and application of the same candidate shall identify the actual settings, accepted-resolution and owned projection units changed, acquired content removed, and authored or still-required content retained, with explicit retention reasons; absent and unverified content shall be distinguished from retained content, and shared native files shall not be reported as deleted when only their selected entry or owned region changes. Native withdrawal is bounded to configured agents in the selected scope; registrations for departing agents and registrations losing their last Pack route remain and are reported as retained without claiming execution stopped. Canonical deletion shall refuse retained native references to package code until the operator explicitly withdraws those registrations.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/reports-removed-and-retained-state`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
