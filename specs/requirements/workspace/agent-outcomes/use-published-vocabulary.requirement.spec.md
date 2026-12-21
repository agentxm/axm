---
type: requirement-spec
id: workspace_agent-outcomes_use-published-vocabulary
verification:
  - name: "Memory checks in agent-outcomes-use-published-vocabulary.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/operations/agent-outcomes-use-published-vocabulary.test.ts
---

# Agent output statuses use one bounded published vocabulary

## Statement

Every agent output status shall identify its extension and agent, use one of the six published lifecycle outcomes and a reason from the shared published reason-code enum, and reject unknown outcomes or reasons.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/agent-outcomes/use-published-vocabulary`.

## Evidence

Memory checks using decision-table, contract (per-change).
