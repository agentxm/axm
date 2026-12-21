---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/uninstall/reports-removed-and-retained-state.requirement.spec.md#uninstall-reports-exact-removed-and-retained-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Uninstall reports exact removed and retained state

## Statement

Uninstall preview and application of the same candidate shall identify the actual settings, accepted-resolution and owned projection units changed, acquired content removed, and authored or still-required content retained, with explicit retention reasons; absent and unverified content shall be distinguished from retained content, and shared native files shall not be reported as deleted when only their selected entry or owned region changes. Native withdrawal is bounded to configured agents in the selected scope; registrations for departing agents and registrations losing their last Pack route remain and are reported as retained without claiming execution stopped. Canonical deletion shall refuse retained native references to package code until the operator explicitly withdraws those registrations.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/reports-removed-and-retained-state`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in reports-removed-and-retained-state.test.ts](<../../packages/core/workspace-features/src/lifecycle/uninstall/reports-removed-and-retained-state.test.ts>)

---

[View source](<../../specs/requirements/cli/uninstall/reports-removed-and-retained-state.requirement.spec.md#uninstall-reports-exact-removed-and-retained-state>)
