---
type: requirement-spec
id: cli_mcps_update_shared-source-update-is-closure-wide
verification:
  - name: "Platform checks in shared-source-update-is-closure-wide.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/update/mcp-connections/shared-source-update-is-closure-wide.test.ts
---

# Updating one locally named connection advances every connection sharing its source

## Statement

When an update targets one locally named package-backed MCP connection, AXM shall advance the single accepted resolution of its shared source and refresh the agent configuration of every connection to that source, rather than advancing the named connection alone.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/update/shared-source-update-is-closure-wide`.

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
