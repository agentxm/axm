---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/adopt/adoption-reaches-every-configured-agent.requirement.spec.md#an-imported-mcp-connection-is-adopted-once-and-reaches-every-configured-agent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An imported MCP connection is adopted once and reaches every configured agent

## Statement

When an MCP connection found in one agent's native configuration is explicitly adopted with mcps adopt, AXM shall record it once without an agent subset and shall report every native target it will write in preview and apply.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Claude Code and Cursor keep distinct project-scope MCP configuration files, so a server present in one file and absent from the other observes adoption reaching a second agent.

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/adopt/adoption-reaches-every-configured-agent`.

- [`cli/mcps/inline-lifecycle-is-idempotent`](<cli-mcps-inline-lifecycle-is-idempotent.requirement.spec-report.md>)

- [`cli/mcps/projects-to-every-configured-agent`](<cli-mcps-projects-to-every-configured-agent.requirement.spec-report.md>)

- [`cli/sync/realizes-desired-state`](<cli-sync-realizes-desired-state.requirement.spec-report.md>)

- [`packages/core/workspace-features/src/configuration/mcp-adoption/adopt-mcp-servers.ts`](<../../packages/core/workspace-features/src/configuration/mcp-adoption/adopt-mcp-servers.ts>)
- Supersedes `cli/mcps/import/adoption-reaches-every-configured-agent`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Platform checks in adoption-reaches-every-configured-agent.test.ts](<../../packages/core/workspace-features/src/configuration/mcp-adoption/adoption-reaches-every-configured-agent.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/adopt/adoption-reaches-every-configured-agent.requirement.spec.md#an-imported-mcp-connection-is-adopted-once-and-reaches-every-configured-agent>)
