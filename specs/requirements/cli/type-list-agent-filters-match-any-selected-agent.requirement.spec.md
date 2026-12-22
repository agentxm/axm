---
type: requirement-spec
id: cli_type-list-agent-filters-match-any-selected-agent
verification:
  - name: "Acceptance platform checks in type-list-agent-filters-match-any-selected-agent.test.ts"
    source: ../../../packages/core/workspace-features/src/inspection/type-list-agent-filters-match-any-selected-agent.test.ts
  - name: "Additional process checks in list-lifecycle.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/list-lifecycle.e2e.test.ts
---

# Agent filters match any selected agent

## Statement

When filtering a root or typed inventory by agents, AXM shall retain only entries of the selected types observed by or configured for any selected agent, applying that selection before source assessment and coverage counts.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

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
