---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace-inventory/leftover-follows-desired-state-reachability.requirement.spec.md#inventory-reports-as-leftover-exactly-the-installed-extensions-desired-state-no-longer-reaches"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Inventory reports as leftover exactly the installed extensions desired state no longer reaches

## Statement

When an extension proven by accepted metadata in the install root is reached by no desired route, the workspace inventory shall classify it as leftover; it shall classify as leftover no extension a desired route reaches and none while desired state is incomplete or accepted ownership is absent; and the extensions it names as leftover shall be the extensions the install-root observation names, so list, lint and sync agree.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace-inventory/leftover-follows-desired-state-reachability`.

- [`cli/sync/removes-leftover-installed-extensions`](<cli-sync-removes-leftover-installed-extensions.requirement.spec-report.md>)

- [`cli/lint/reports-installed-but-not-configured`](<cli-lint-reports-installed-but-not-configured.requirement.spec-report.md>)

- [`cli/lock-state-never-creates-reachability`](<cli-lock-state-never-creates-reachability.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in leftover-follows-desired-state-reachability.test.ts](<../../packages/core/workspace-features/src/sync/leftover-follows-desired-state-reachability.test.ts>)

---

[View source](<../../specs/requirements/workspace-inventory/leftover-follows-desired-state-reachability.requirement.spec.md#inventory-reports-as-leftover-exactly-the-installed-extensions-desired-state-no-longer-reaches>)
