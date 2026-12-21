---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/workspace-state/physical-observations-preserve-live-boundaries.requirement.spec.md#physical-observation-reuse-preserves-isolation-and-live-boundaries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Physical observation reuse preserves isolation and live boundaries

## Statement

A stable physical observation phase shall coalesce equivalent reads and completed local failures while preserving exact path spelling, encoding and directory-option semantics; mutable byte buffers and directory results shall be independently owned by callers; mutation shall invalidate observations before writing, expired ports shall read live, and new phases shall retry local failures; cancelling a waiter shall preserve surviving demand; abandoned demand shall be retryable, with truthful execution and reuse accounting independent of tracing.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/workspace-state/physical-observations-preserve-live-boundaries`.

## Evidence

Platform checks using example, decision-table (per-change).

Production observation ports read and mutate real files; counted and deferred filesystem calls make coalescing, failure reuse, cancellation and accounting observable.

## Verification

- [Platform checks in physical-observations-preserve-live-boundaries.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/workspace/physical-observations-preserve-live-boundaries.test.ts>)

---

[View source](<../../specs/requirements/workspace/workspace-state/physical-observations-preserve-live-boundaries.requirement.spec.md#physical-observation-reuse-preserves-isolation-and-live-boundaries>)
