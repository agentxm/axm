---
type: requirement-spec
id: cli_mcps_uninstall_removes-one-local-connection-at-a-time
verification:
  - name: "Platform checks in removes-one-local-connection-at-a-time.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/uninstall/mcp-connections/removes-one-local-connection-at-a-time.test.ts
---

# Uninstall removes one local MCP connection and retains shared source state

## Statement

When a locally named MCP connection is uninstalled, AXM shall remove only that connection from axm.json and agent configuration, and shall retain the shared source's package content and accepted resolution until no connection to that source remains.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/uninstall/removes-one-local-connection-at-a-time`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
