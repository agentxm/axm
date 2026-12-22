---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/filters-registry-lifecycle.requirement.spec.md#lifecycle-listings-distinguish-archival-and-deprecation-and-combine-them-as-a-union"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lifecycle listings distinguish archival and deprecation and combine them as a union

## Statement

An explicitly requested archived or deprecated listing shall select installations carrying the corresponding Registry metadata, the combined lifecycle listing shall return each installation matching either status once, and every matching row shall preserve separate archival and deprecation metadata including available replacement guidance, without mutating the workspace.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/filters-registry-lifecycle`.

- [`cli/list/reports-deprecation-guidance`](<cli-list-reports-deprecation-guidance.requirement.spec-report.md>)

- [`cli/list/ordinary-inventory-is-local`](<cli-list-ordinary-inventory-is-local.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table (per-change).

Production inventory and Registry decoding inspect a temporary workspace through a recorded Registry port; a decision table covers independent and overlapping lifecycle states and verifies the workspace remains unchanged.

The built CLI publishes and installs fixture extensions in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.

## Verification

- [Acceptance platform checks in filters-registry-lifecycle.test.ts](<../../packages/core/workspace-features/src/inspection/extension-list/filters-registry-lifecycle.test.ts>)
- [Additional process checks in list-lifecycle.e2e.test.ts](<../../apps/cli-e2e/src/list-lifecycle.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/list/filters-registry-lifecycle.requirement.spec.md#lifecycle-listings-distinguish-archival-and-deprecation-and-combine-them-as-a-union>)
