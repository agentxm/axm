---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/desired-state/evaluation-is-deterministic.requirement.spec.md#equivalent-declarations-evaluate-to-one-desired-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Equivalent declarations evaluate to one desired state

## Statement

For equivalent settings, Registry bindings, accepted resolutions, and Pack documents, desired-state evaluation shall settle the same nodes, closures, problems, membership knowledge, and semantic identity regardless of the order declarations are enumerated in, and a difference confined to diagnostic wording shall not change that identity.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/desired-state/evaluation-is-deterministic`.

- [`cli/sync/no-op-convergence-validates-current-observation`](<cli-sync-no-op-convergence-validates-current-observation.requirement.spec-report.md>)

- [`workspace/desired-state/effective-constraint-has-one-owner`](<workspace-desired-state-effective-constraint-has-one-owner.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in evaluation-is-deterministic.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/workspace/evaluation-is-deterministic.test.ts>)

---

[View source](<../../specs/requirements/workspace/desired-state/evaluation-is-deterministic.requirement.spec.md#equivalent-declarations-evaluate-to-one-desired-state>)
