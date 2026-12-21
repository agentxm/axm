---
type: requirement-spec
id: cli_agent-selection-is-membership-or-filter
verification:
  - name: "Acceptance memory checks in agent-selection-is-membership-or-filter.test.ts"
    source: ../../../apps/cli/src/cli-flags/agent-selection-is-membership-or-filter.test.ts
  - name: "Additional process checks in typed-inspection-agent-filters.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/typed-inspection-agent-filters.e2e.test.ts
---

# The agent option configures workspace membership or filters inspection

## Statement

A command shall accept the agent option only to choose the workspace's configured agents or to filter read-only inspection, shall reject an unsupported identifier supplied through that option before any work begins, and shall not use that option to narrow the agents for one extension. Subagent inspection shall reject combining the agent filter with target rendering.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

The agent catalog shipped with the CLI is the only source of supported agent identifiers, so an identifier outside it can be refused without consulting the workspace.

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../axm.system.spec.md#agent-interoperability)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/agent-selection-is-membership-or-filter`.

- `axm init --agent`

- `axm install --agent`

- `axm list --agent`

- `axm skills list --agent`

- `axm subagents list --agent`

- [`cli/sync/realizes-desired-state`](sync/realizes-desired-state.requirement.spec.md)

- `cli/agents/membership-changes-realize-affected-outputs`

## Evidence

Runs the real subagent show parser and runtime to prove inspection filters cannot be combined with rendering, and that the usage error precedes workspace validation without writes.

Memory checks using contract, example (per-change).
