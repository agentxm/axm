---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/workspace-state/shared-document-observations-are-immutable.requirement.spec.md#consumers-cannot-alter-shared-document-observations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Consumers cannot alter shared document observations

## Statement

A consumer's attempted mutation of shared decoded settings, accepted resolutions, or raw document evidence shall not change the values observed by another consumer of those document cells.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/workspace-state/shared-document-observations-are-immutable`.

## Evidence

Platform checks using example (per-change).

The production scoped cells read and decode real settings and lockfile bytes before independent consumers attempt mutations.

## Verification

- [Platform checks in shared-document-observations-are-immutable.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/observed/shared-document-observations-are-immutable.test.ts>)

---

[View source](<../../specs/requirements/workspace/workspace-state/shared-document-observations-are-immutable.requirement.spec.md#consumers-cannot-alter-shared-document-observations>)
