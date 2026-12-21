---
type: requirement-spec
id: workspace_desired-state_evaluation-is-deterministic
verification:
  - name: "Memory checks in evaluation-is-deterministic.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/workspace/evaluation-is-deterministic.test.ts
---

# Equivalent declarations evaluate to one desired state

## Statement

For equivalent settings, Registry bindings, accepted resolutions, and Pack documents, desired-state evaluation shall settle the same nodes, closures, problems, membership knowledge, and semantic identity regardless of the order declarations are enumerated in, and a difference confined to diagnostic wording shall not change that identity.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/desired-state/evaluation-is-deterministic`.

- [`cli/sync/no-op-convergence-validates-current-observation`](../../cli/sync/no-op-convergence-validates-current-observation.requirement.spec.md)

- [`workspace/desired-state/effective-constraint-has-one-owner`](effective-constraint-has-one-owner.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
