---
type: requirement-spec
id: cli_type-shows-filter-agent-outcomes
verification:
  - name: "Platform checks in type-shows-filter-agent-outcomes.test.ts"
    source: ../../../packages/core/workspace-features/src/inspection/type-shows-filter-agent-outcomes.test.ts
---

# Typed inspection filters outcomes and identifies unconfigured agents

## Statement

Every typed show route shall filter agent output statuses to the selected agents and report each requested unconfigured agent as not configured, without changing workspace membership or durable state.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/type-shows-filter-agent-outcomes`.

- [`cli/agent-selection-is-membership-or-filter`](agent-selection-is-membership-or-filter.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
