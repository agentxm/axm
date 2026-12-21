---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/preserves-unowned-agent-content.requirement.spec.md#sync-preserves-content-outside-declaration-or-ownership-authority"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync preserves content outside declaration or ownership authority

## Statement

For file artifacts outside native MCP and Hook declaration authority, sync shall retire or overwrite only content with AXM ownership proof and preserve hand-authored neighbors. For native MCP entries and Hook registrations, validated effective declarations shall authorize their exact units without a marker or adoption gate; sync shall preserve unselected native units and shall not prune registrations solely because their declarations disappear.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Less unapproved change](<../jobs/limit-the-consequences-of-delegation.job.spec-report.md#less-unapproved-change>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/preserves-unowned-agent-content`.

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in preserves-unowned-agent-content.test.ts](<../../packages/core/workspace-features/src/sync/preserves-unowned-agent-content.test.ts>)

## Related specifications

**Feature**

- [Reconcile a workspace](<../features/reconcile-a-workspace.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/sync/preserves-unowned-agent-content.requirement.spec.md#sync-preserves-content-outside-declaration-or-ownership-authority>)
