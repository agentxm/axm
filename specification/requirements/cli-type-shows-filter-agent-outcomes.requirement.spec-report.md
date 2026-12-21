---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/type-shows-filter-agent-outcomes.requirement.spec.md#typed-inspection-filters-outcomes-and-identifies-unconfigured-agents"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Typed inspection filters outcomes and identifies unconfigured agents

## Statement

Every typed show route shall filter agent output statuses to the selected agents and report each requested unconfigured agent as not configured, without changing workspace membership or durable state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/type-shows-filter-agent-outcomes`.

- [`cli/agent-selection-is-membership-or-filter`](<cli-agent-selection-is-membership-or-filter.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table, example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in type-shows-filter-agent-outcomes.test.ts](<../../packages/core/workspace-features/src/inspection/type-shows-filter-agent-outcomes.test.ts>)

---

[View source](<../../specs/requirements/cli/type-shows-filter-agent-outcomes.requirement.spec.md#typed-inspection-filters-outcomes-and-identifies-unconfigured-agents>)
