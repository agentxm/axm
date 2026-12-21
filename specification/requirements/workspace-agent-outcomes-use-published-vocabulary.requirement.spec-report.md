---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/agent-outcomes/use-published-vocabulary.requirement.spec.md#agent-output-statuses-use-one-bounded-published-vocabulary"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Agent output statuses use one bounded published vocabulary

## Statement

Every agent output status shall identify its extension and agent, use one of the six published lifecycle outcomes and a reason from the shared published reason-code enum, and reject unknown outcomes or reasons.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/agent-outcomes/use-published-vocabulary`.

## Evidence

Memory checks using decision-table, contract (per-change).

## Verification

- [Memory checks in agent-outcomes-use-published-vocabulary.test.ts](<../../packages/core/workspace-kernel/src/operations/agent-outcomes-use-published-vocabulary.test.ts>)

---

[View source](<../../specs/requirements/workspace/agent-outcomes/use-published-vocabulary.requirement.spec.md#agent-output-statuses-use-one-bounded-published-vocabulary>)
