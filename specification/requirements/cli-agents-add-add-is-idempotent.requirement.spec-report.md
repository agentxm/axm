---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agents/add/add-is-idempotent.requirement.spec.md#adding-an-already-configured-coding-agent-is-a-successful-no-op"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Adding an already configured coding agent is a successful no-op

## Statement

When a coding agent the workspace already configures is added again, AXM shall report a no-op outcome and shall not change the agent set or that agent's realized outputs.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/add/add-is-idempotent`.

- Supersedes `cli/agents/membership-changes-realize-affected-outputs`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Platform checks in add-is-idempotent.test.ts](<../../packages/core/workspace-features/src/configuration/membership/add-is-idempotent.test.ts>)

---

[View source](<../../specs/requirements/cli/agents/add/add-is-idempotent.requirement.spec.md#adding-an-already-configured-coding-agent-is-a-successful-no-op>)
