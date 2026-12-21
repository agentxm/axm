---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/workspace-state/pack-observations-are-phase-scoped.requirement.spec.md#pack-document-reuse-preserves-ownership-and-phase-lifetime"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack document reuse preserves ownership and phase lifetime

## Statement

Equivalent Pack document reads within an active phase shall share decoding and immutable observations; cancelling one waiter shall preserve surviving demand, abandoned reads shall be retryable, and expired observations shall not replace live reads; reuse accounting shall describe executions and reuse independently of tracing being enabled.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/workspace-state/pack-observations-are-phase-scoped`.

## Evidence

Platform checks using example, decision-table (per-change).

The production Pack manifest adapter reads real files through a counted filesystem and deferred reads make cancellation deterministic.

## Verification

- [Platform checks in pack-observations-are-phase-scoped.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/workspace/adapters/filesystem/pack-observations-are-phase-scoped.test.ts>)

---

[View source](<../../specs/requirements/workspace/workspace-state/pack-observations-are-phase-scoped.requirement.spec.md#pack-document-reuse-preserves-ownership-and-phase-lifetime>)
