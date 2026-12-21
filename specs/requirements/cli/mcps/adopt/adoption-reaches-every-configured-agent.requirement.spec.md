---
type: requirement-spec
id: cli_mcps_adopt_adoption-reaches-every-configured-agent
verification:
  - name: "Platform checks in adoption-reaches-every-configured-agent.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/mcp-adoption/adoption-reaches-every-configured-agent.test.ts
---

# An imported MCP connection is adopted once and reaches every configured agent

## Statement

When an MCP connection found in one agent's native configuration is explicitly adopted with mcps adopt, AXM shall record it once without an agent subset and shall report every native target it will write in preview and apply.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

Claude Code and Cursor keep distinct project-scope MCP configuration files, so a server present in one file and absent from the other observes adoption reaching a second agent.

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/adopt/adoption-reaches-every-configured-agent`.

- [`cli/mcps/inline-lifecycle-is-idempotent`](../inline-lifecycle-is-idempotent.requirement.spec.md)

- [`cli/mcps/projects-to-every-configured-agent`](../projects-to-every-configured-agent.requirement.spec.md)

- [`cli/sync/realizes-desired-state`](../../sync/realizes-desired-state.requirement.spec.md)

- [`packages/core/workspace-features/src/configuration/mcp-adoption/adopt-mcp-servers.ts`](../../../../../packages/core/workspace-features/src/configuration/mcp-adoption/adopt-mcp-servers.ts)
- Supersedes `cli/mcps/import/adoption-reaches-every-configured-agent`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
