---
type: requirement-spec
id: cli_mcps_adopt_selected-batch-is-atomic
verification:
  - name: "Platform checks in selected-batch-is-atomic.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/mcp-adoption/selected-batch-is-atomic.test.ts
---

# The explicitly selected MCP adoption batch commits atomically

## Statement

AXM shall treat all discovered unmanaged MCP candidates as one adoption batch unless names explicitly select a subset; any selected blocker or stale native source shall prevent the batch from changing desired state or native files, while a valid explicit subset may commit without altering excluded declarations.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/adopt/selected-batch-is-atomic`.

- [`cli/mutations-are-closure-atomic`](../../mutations-are-closure-atomic.requirement.spec.md)
- Supersedes `cli/mcps/import/selected-batch-is-atomic`.

## Evidence

Platform checks using example (per-change).

Temporary workspace and native files observe the transaction and stale-source boundary.
