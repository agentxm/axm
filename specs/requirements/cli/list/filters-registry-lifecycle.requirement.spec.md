---
type: requirement-spec
id: cli_list_filters-registry-lifecycle
verification:
  - name: "Acceptance platform checks in filters-registry-lifecycle.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/extension-list/filters-registry-lifecycle.test.ts
  - name: "Additional process checks in list-lifecycle.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/list-lifecycle.e2e.test.ts
---

# Lifecycle listings distinguish archival and deprecation and combine them as a union

## Statement

An explicitly requested archived or deprecated listing shall select installations carrying the corresponding Registry metadata, the combined lifecycle listing shall return each installation matching either status once, and every matching row shall preserve separate archival and deprecation metadata including available replacement guidance, without mutating the workspace.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/filters-registry-lifecycle`.

- [`cli/list/reports-deprecation-guidance`](reports-deprecation-guidance.requirement.spec.md)

- [`cli/list/ordinary-inventory-is-local`](ordinary-inventory-is-local.requirement.spec.md)

## Evidence

Platform checks using decision-table (per-change).

Production inventory and Registry decoding inspect a temporary workspace through a recorded Registry port; a decision table covers independent and overlapping lifecycle states and verifies the workspace remains unchanged.

The built CLI publishes and installs fixture extensions in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.
