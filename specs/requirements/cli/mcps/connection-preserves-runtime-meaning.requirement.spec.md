---
type: requirement-spec
id: cli_mcps_connection-preserves-runtime-meaning
verification:
  - name: "Memory checks in connection-preserves-runtime-meaning.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/agent-adapters/mcps/connection-preserves-runtime-meaning.test.ts
---

# MCP connections preserve explicit invocation meaning

## Statement

AXM shall preserve the explicitly declared transport, executable, ordered arguments, directory base and literal or symbolic values of an MCP connection, without shell splitting, environment resolution or URL-based transport inference, while reserving protocol metadata including Mcp-Param-* for the host.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/connection-preserves-runtime-meaning`.

## Evidence

Memory checks using decision-table, example (per-change).
