---
type: requirement-spec
id: workspace_mcps_external-resolutions-remain-reachable
verification:
  - name: "Memory checks in external-mcp-resolutions-remain-reachable.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/workspace/external-mcp-resolutions-remain-reachable.test.ts
---

# External MCP connections retain their exact accepted source resolution

## Statement

AXM shall bind a Git or local MCP connection to an accepted resolution only when its source authority and declared locator identify one exact accepted package, retain that row while the connection remains desired, and use its accepted package identity for native ownership proof.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/mcps/external-resolutions-remain-reachable`.

## Evidence

Memory checks using example, decision-table (per-change).
