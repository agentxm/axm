---
type: requirement-spec
id: cli_mcps_list_local-name-source-and-resolution-are-distinct
verification:
  - name: "Platform checks in local-name-source-and-resolution-are-distinct.test.ts"
    source: ../../../../../packages/core/workspace-features/src/inspection/mcps/local-name-source-and-resolution-are-distinct.test.ts
---

# The machine MCP inventory distinguishes local connection identity from source resolution

## Statement

When listing MCP connections, AXM shall report each local name and source separately, including aliases sharing a package. Package-backed connections shall report package installation and resolution. Inline connections shall report observed native configuration presence instead (null when unreadable and no positive observation exists), omitting installation, version, resolution and source lock claims from list and show. Canonical package observations shall count only for connections bound to the observed source, even when another Registry publishes the same qualified name. Show --all shall report every configured agent's outcome for the connection — naming an agent that cannot represent it as unsupported rather than omitting it.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/list/local-name-source-and-resolution-are-distinct`.

- [`packages/core/workspace-features/src/inspection/inventory-document.ts`](../../../../../packages/core/workspace-features/src/inspection/inventory-document.ts)

- [`cli/mcps/projects-to-every-configured-agent`](../projects-to-every-configured-agent.requirement.spec.md)

## Evidence

Platform checks using example, contract (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
