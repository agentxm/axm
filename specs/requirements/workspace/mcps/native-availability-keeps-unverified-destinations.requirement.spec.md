---
type: requirement-spec
id: workspace_mcps_native-availability-keeps-unverified-destinations
verification:
  - name: "Platform checks in native-mcp-availability.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/mcps/native-mcp-availability.test.ts
---

# MCP availability preserves every destination and unresolved native support

## Statement

AXM shall distinguish unavailable native MCP support from known support whose writer or destination is unverified, retain every selected native destination in its plan, and never report an unresolved destination as current or successfully removed.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/mcps/native-availability-keeps-unverified-destinations`.

## Evidence

Platform checks using example, decision-table (per-change).

Captured native configuration roots and temporary files distinguish unresolved paths from absent native output.
