---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/realizes-desired-state.requirement.spec.md#sync-realizes-desired-additions-and-removes-what-desired-state-no-longer-includes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync realizes desired additions and removes what desired state no longer includes

## Statement

Sync shall realize desired installations and activation within all types or the union of explicitly selected types without duplicates, accepting a first resolution when absent and restoring missing content only from its accepted identity, shall remove unreachable accepted records, verified acquired installations and obsolete owned file outputs when reachability and ownership are established, retain native MCP and Hook registrations after lost reachability, and retain canonical content and accepted source integrity while native registrations reference its code, preserving authored and unowned content, shall keep the owned outputs of every desired extension whose own closure is blocked in a run that commits others, and shall report convergence only when every required postcondition in its scope is satisfied. A missing bundled AXM skill shall block sync with a scoped bundled install recovery instead of resolving an authored workspace source.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Less setup drift](<../jobs/reproduce-a-working-setup.job.spec-report.md#less-setup-drift>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/realizes-desired-state`.

- [`cli/sync/preserves-configuration-and-resolutions`](<cli-sync-preserves-configuration-and-resolutions.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in realizes-desired-state.test.ts](<../../packages/core/workspace-features/src/sync/realizes-desired-state.test.ts>)

## Related specifications

**Feature**

- [Reconcile a workspace](<../features/reconcile-a-workspace.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/sync/realizes-desired-state.requirement.spec.md#sync-realizes-desired-additions-and-removes-what-desired-state-no-longer-includes>)
