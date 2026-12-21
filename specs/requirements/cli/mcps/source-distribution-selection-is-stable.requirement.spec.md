---
type: requirement-spec
id: cli_mcps_source-distribution-selection-is-stable
verification:
  - name: "Memory checks in source-distribution-selection-is-stable.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/agent-adapters/mcps/source-distribution-selection-is-stable.test.ts
---

# MCP source distribution choice is explicit and stable

## Statement

AXM shall select one distribution per local MCP connection independently of agent order, persist a selector based on stable distribution properties, and refuse unresolved, disappearing or ambiguous selections before projection.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/source-distribution-selection-is-stable`.

## Evidence

Memory checks using decision-table, example (per-change).
