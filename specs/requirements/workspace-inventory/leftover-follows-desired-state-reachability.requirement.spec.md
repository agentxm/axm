---
type: requirement-spec
id: workspace-inventory_leftover-follows-desired-state-reachability
verification:
  - name: "Platform checks in leftover-follows-desired-state-reachability.test.ts"
    source: ../../../packages/core/workspace-features/src/sync/leftover-follows-desired-state-reachability.test.ts
---

# Inventory reports as leftover exactly the installed extensions desired state no longer reaches

## Statement

When an extension proven by accepted metadata in the install root is reached by no desired route, the workspace inventory shall classify it as leftover; it shall classify as leftover no extension a desired route reaches and none while desired state is incomplete or accepted ownership is absent; and the extensions it names as leftover shall be the extensions the install-root observation names, so list, lint and sync agree.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace-inventory/leftover-follows-desired-state-reachability`.

- [`cli/sync/removes-leftover-installed-extensions`](../cli/sync/removes-leftover-installed-extensions.requirement.spec.md)

- [`cli/lint/reports-installed-but-not-configured`](../cli/lint/reports-installed-but-not-configured.requirement.spec.md)

- [`cli/lock-state-never-creates-reachability`](../cli/lock-state-never-creates-reachability.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
