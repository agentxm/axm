---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/projects-to-every-configured-agent.requirement.spec.md#mcp-connections-reach-every-configured-agent-that-can-represent-them"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP connections reach every configured agent that can represent them

## Statement

When an MCP connection is desired and enabled, however it entered the workspace — added, authored inline, adopted from one agent's own native configuration, or supplied by an installed Pack — reconciliation shall write it to the native configuration of every configured agent that can represent it, shall account for every configured agent and distinguish unsupported native scope from known native support whose AXM writer or destination is unverified rather than omitting either, shall judge whether each agent's entry is current from its decoded native value and report a hand-edited entry as stale under one reason code in every inspection surface, shall repair it without further change on the next run, shall write no connection that is configured as disabled, and shall disable or remove only selected named entries when desired state explicitly disables them or a targeted withdrawal captures the declaration before removing it. Removing a declaration or agent, renaming, and lost Pack reachability alone shall preserve native registrations. Declaration authority shall create missing entries, leave equal decoded entries unchanged, and completely replace different or previously marked entries without adoption.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Claude Code and Cursor keep distinct project-scope MCP configuration files, so two native files observe two agents.

An unmanaged server declared in one agent's own configuration file is the only shape adoption records, so one such declaration stands for every adopted entry.

Amp has catalogued native MCP support without a verified AXM writer, while Hermes has no project-scope MCP support; these exercise different availability outcomes.

A Pack supplies a member's acquisition route while settings retain its selected distribution, so one such Pack stands for every Pack-supplied connection.

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/projects-to-every-configured-agent`.

- [`cli/mcps/adopt/adoption-reaches-every-configured-agent`](<cli-mcps-adopt-adoption-reaches-every-configured-agent.requirement.spec-report.md>)

- [`cli/mcps/inline-lifecycle-is-idempotent`](<cli-mcps-inline-lifecycle-is-idempotent.requirement.spec-report.md>)

- `cli/mcps/inline-authority-is-operation-coherent`

- [`cli/activation-follows-desired-state`](<cli-activation-follows-desired-state.requirement.spec-report.md>)

## Evidence

Drives every catalog extension type — including the mcp-server and pack types that cannot be sourced from a local package in memory — through authored creation, disable, enable, and uninstall in the real CLI process, proving preview purity, preview/apply agreement, native agent files, and lint-clean workspace state after each phase, and projects one MCP server's activation into every configured agent's native configuration.

Platform checks using example, decision-table (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Acceptance platform checks in projects-to-every-configured-agent.test.ts](<../../packages/core/workspace-features/src/sync/mcps/projects-to-every-configured-agent.test.ts>)
- [Additional process checks in activation-lifecycle.e2e.test.ts](<../../apps/cli-e2e/src/activation-lifecycle.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/projects-to-every-configured-agent.requirement.spec.md#mcp-connections-reach-every-configured-agent-that-can-represent-them>)
