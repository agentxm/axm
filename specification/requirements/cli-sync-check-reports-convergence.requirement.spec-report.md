---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/check-reports-convergence.requirement.spec.md#a-sync-check-reports-whether-managed-output-needs-updating"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A sync check reports whether managed output needs updating

## Statement

When sync --preview --fail-on-change can assess workspace, type or target reconciliation, AXM shall return exit status 0 with a no-op result when no reconciliation is needed and exit status 1 with divergence and the complete preview plan when changes are needed.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Less setup drift](<../jobs/reproduce-a-working-setup.job.spec-report.md#less-setup-drift>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/check-reports-convergence`.

- [`cli/sync/preview-is-pure`](<cli-sync-preview-is-pure.requirement.spec-report.md>)

- [`apps/cli/src/root/sync/handler.test.ts`](<../../apps/cli/src/root/sync/handler.test.ts>)

- [`apps/cli/help/topics/workspace-state.md`](<../../apps/cli/help/topics/workspace-state.md>)

## Evidence

Process checks using example (per-change).

Separate invocations of the built CLI expose the exit status and machine result consumed by automation, including the distinction between an ordinary preview and a convergence check against the same persisted workspace.

## Verification

- [Process checks in sync-check-reports-convergence.e2e.test.ts](<../../apps/cli-e2e/src/sync-check-reports-convergence.e2e.test.ts>)

## Related specifications

**Feature**

- [Reconcile a workspace](<../features/reconcile-a-workspace.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/sync/check-reports-convergence.requirement.spec.md#a-sync-check-reports-whether-managed-output-needs-updating>)
