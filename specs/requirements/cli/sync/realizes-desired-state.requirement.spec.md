---
type: requirement-spec
id: cli_sync_realizes-desired-state
verification:
  - name: "Platform checks in realizes-desired-state.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/realizes-desired-state.test.ts
---

# Sync realizes desired additions and removes what desired state no longer includes

## Statement

Sync shall realize desired installations and activation within all types or the union of explicitly selected types without duplicates, accepting a first resolution when absent and restoring missing content only from its accepted identity, shall remove unreachable accepted records, verified acquired installations and obsolete owned file outputs when reachability and ownership are established, retain native MCP and Hook registrations after lost reachability, and retain canonical content and accepted source integrity while native registrations reference its code, preserving authored and unowned content, shall keep the owned outputs of every desired extension whose own closure is blocked in a run that commits others, and shall report convergence only when every required postcondition in its scope is satisfied. A missing bundled AXM skill shall block sync with a scoped bundled install recovery instead of resolving an authored workspace source.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Less setup drift](../../../jobs/align.job.spec.md#less-setup-drift)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/realizes-desired-state`.

- [`cli/sync/preserves-configuration-and-resolutions`](preserves-configuration-and-resolutions.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
