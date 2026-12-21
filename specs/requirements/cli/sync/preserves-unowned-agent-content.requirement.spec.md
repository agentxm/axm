---
type: requirement-spec
id: cli_sync_preserves-unowned-agent-content
verification:
  - name: "Platform checks in preserves-unowned-agent-content.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/preserves-unowned-agent-content.test.ts
---

# Sync preserves content outside declaration or ownership authority

## Statement

For file artifacts outside native MCP and Hook declaration authority, sync shall retire or overwrite only content with AXM ownership proof and preserve hand-authored neighbors. For native MCP entries and Hook registrations, validated effective declarations shall authorize their exact units without a marker or adoption gate; sync shall preserve unselected native units and shall not prune registrations solely because their declarations disappear.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Less unapproved change](../../../jobs/govern.job.spec.md#less-unapproved-change)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/preserves-unowned-agent-content`.

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
