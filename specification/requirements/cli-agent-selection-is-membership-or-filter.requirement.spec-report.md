---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agent-selection-is-membership-or-filter.requirement.spec.md#the-agent-option-configures-workspace-membership-or-filters-inspection"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The agent option configures workspace membership or filters inspection

## Statement

A command shall accept the agent option only to choose the workspace's configured agents or to filter read-only inspection, shall reject an unsupported identifier supplied through that option before any work begins, and shall not use that option to narrow the agents for one extension. Subagent inspection shall reject combining the agent filter with target rendering.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

The agent catalog shipped with the CLI is the only source of supported agent identifiers, so an identifier outside it can be refused without consulting the workspace.

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/agent-selection-is-membership-or-filter`.

- `axm init --agent`

- `axm install --agent`

- `axm list --agent`

- `axm skills list --agent`

- `axm subagents list --agent`

- [`cli/sync/realizes-desired-state`](<cli-sync-realizes-desired-state.requirement.spec-report.md>)

- `cli/agents/membership-changes-realize-affected-outputs`

## Evidence

Runs the real subagent show parser and runtime to prove inspection filters cannot be combined with rendering, and that the usage error precedes workspace validation without writes.

Memory checks using contract, example (per-change).

## Verification

- [Acceptance memory checks in agent-selection-is-membership-or-filter.test.ts](<../../apps/cli/src/cli-flags/agent-selection-is-membership-or-filter.test.ts>)
- [Additional process checks in typed-inspection-agent-filters.e2e.test.ts](<../../apps/cli-e2e/src/typed-inspection-agent-filters.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/agent-selection-is-membership-or-filter.requirement.spec.md#the-agent-option-configures-workspace-membership-or-filters-inspection>)
