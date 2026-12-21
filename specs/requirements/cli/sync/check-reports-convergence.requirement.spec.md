---
type: requirement-spec
id: cli_sync_check-reports-convergence
verification:
  - name: "Process checks in sync-check-reports-convergence.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/sync-check-reports-convergence.e2e.test.ts
---

# A sync check reports whether managed output needs updating

## Statement

When sync --preview --fail-on-change can assess workspace, type or target reconciliation, AXM shall return exit status 0 with a no-op result when no reconciliation is needed and exit status 1 with divergence and the complete preview plan when changes are needed.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Less setup drift](../../../jobs/align.job.spec.md#less-setup-drift)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/check-reports-convergence`.

- [`cli/sync/preview-is-pure`](preview-is-pure.requirement.spec.md)

- [`apps/cli/src/root/sync/handler.test.ts`](../../../../apps/cli/src/root/sync/handler.test.ts)

- [`apps/cli/help/topics/workspace-state.md`](../../../../apps/cli/help/topics/workspace-state.md)

## Evidence

Process checks using example (per-change).

Separate invocations of the built CLI expose the exit status and machine result consumed by automation, including the distinction between an ordinary preview and a convergence check against the same persisted workspace.
