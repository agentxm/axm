---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/mcps/external-resolutions-remain-reachable.requirement.spec.md#external-mcp-connections-retain-their-exact-accepted-source-resolution"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# External MCP connections retain their exact accepted source resolution

## Statement

AXM shall bind a Git or local MCP connection to an accepted resolution only when its source authority and declared locator identify one exact accepted package, retain that row while the connection remains desired, and use its accepted package identity for native ownership proof.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/mcps/external-resolutions-remain-reachable`.

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in external-mcp-resolutions-remain-reachable.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/workspace/external-mcp-resolutions-remain-reachable.test.ts>)

---

[View source](<../../specs/requirements/workspace/mcps/external-resolutions-remain-reachable.requirement.spec.md#external-mcp-connections-retain-their-exact-accepted-source-resolution>)
