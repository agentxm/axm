---
type: requirement-spec
id: cli_agents_add_add-is-idempotent
verification:
  - name: "Platform checks in add-is-idempotent.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/membership/add-is-idempotent.test.ts
---

# Adding an already configured coding agent is a successful no-op

## Statement

When a coding agent the workspace already configures is added again, AXM shall report a no-op outcome and shall not change the agent set or that agent's realized outputs.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/add/add-is-idempotent`.

- Supersedes `cli/agents/membership-changes-realize-affected-outputs`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
