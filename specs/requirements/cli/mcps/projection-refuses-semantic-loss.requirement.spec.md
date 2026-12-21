---
type: requirement-spec
id: cli_mcps_projection-refuses-semantic-loss
verification:
  - name: "Memory checks in projection-refuses-semantic-loss.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/agent-adapters/mcps/projection-refuses-semantic-loss.test.ts
---

# Native MCP projection refuses semantic loss

## Statement

AXM shall render one explicitly selected MCP invocation using the target host's supported per-field semantics, preserve literal tokens and native credential references, and refuse unrepresentable transports, interpolation and execution syntax without shims.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/projection-refuses-semantic-loss`.

## Evidence

Memory checks using decision-table, example (per-change).
