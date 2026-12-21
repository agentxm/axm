---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/new/creates-inactive-workspace-content.requirement.spec.md#creating-an-mcp-extension-leaves-the-connection-inactive"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creating an MCP extension leaves the connection inactive

## Statement

For a free name, mcps new shall create an editable workspace manifest without an inferred distribution and a disabled declaration without modifying native configuration or claiming an existing native registration.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/new/creates-inactive-workspace-content`.

- [`packages/core/workspace-features/src/authoring/create/scaffolds/mcp-server.ts`](<../../packages/core/workspace-features/src/authoring/create/scaffolds/mcp-server.ts>)
- Supersedes `cli/mcps/new/creates-enabled-workspace-content`.

## Evidence

Platform checks using example (per-change).

A real workspace exposes both new files and any unintended changes to shared or private native configurations.

## Verification

- [Platform checks in creates-inactive-workspace-content.test.ts](<../../packages/core/workspace-features/src/authoring/create/mcp-connections/creates-inactive-workspace-content.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/new/creates-inactive-workspace-content.requirement.spec.md#creating-an-mcp-extension-leaves-the-connection-inactive>)
