---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/list/local-name-source-and-resolution-are-distinct.requirement.spec.md#the-machine-mcp-inventory-distinguishes-local-connection-identity-from-source-resolution"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The machine MCP inventory distinguishes local connection identity from source resolution

## Statement

When listing MCP connections, AXM shall report each local name and source separately, including aliases sharing a package. Package-backed connections shall report package installation and resolution. Inline connections shall report observed native configuration presence instead (null when unreadable and no positive observation exists), omitting installation, version, resolution and source lock claims from list and show. Canonical package observations shall count only for connections bound to the observed source, even when another Registry publishes the same qualified name. Show --all shall report every configured agent's outcome for the connection — naming an agent that cannot represent it as unsupported rather than omitting it.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/list/local-name-source-and-resolution-are-distinct`.

- [`packages/core/workspace-features/src/inspection/inventory-document.ts`](<../../packages/core/workspace-features/src/inspection/inventory-document.ts>)

- [`cli/mcps/projects-to-every-configured-agent`](<cli-mcps-projects-to-every-configured-agent.requirement.spec-report.md>)

## Evidence

Platform checks using example, contract (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.

## Verification

- [Platform checks in local-name-source-and-resolution-are-distinct.test.ts](<../../packages/core/workspace-features/src/inspection/mcps/local-name-source-and-resolution-are-distinct.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/list/local-name-source-and-resolution-are-distinct.requirement.spec.md#the-machine-mcp-inventory-distinguishes-local-connection-identity-from-source-resolution>)
