---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/type-list-agent-filters-match-any-selected-agent.requirement.spec.md#agent-filters-match-any-selected-agent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Agent filters match any selected agent

## Statement

When filtering a root or typed inventory by agents, AXM shall retain only entries of the selected types observed by or configured for any selected agent, applying that selection before source assessment and coverage counts.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/type-list-agent-filters-match-any-selected-agent`.

- `apps/cli/src/root/skills/list.test.ts`

- `apps/cli/src/root/subagents/list/handler.test.ts`

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

The built CLI publishes and installs fixture extensions in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.

## Verification

- [Acceptance platform checks in type-list-agent-filters-match-any-selected-agent.test.ts](<../../packages/core/workspace-features/src/inspection/type-list-agent-filters-match-any-selected-agent.test.ts>)
- [Additional process checks in list-lifecycle.e2e.test.ts](<../../apps/cli-e2e/src/list-lifecycle.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/type-list-agent-filters-match-any-selected-agent.requirement.spec.md#agent-filters-match-any-selected-agent>)
