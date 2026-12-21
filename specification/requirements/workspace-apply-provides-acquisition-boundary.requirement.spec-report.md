---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/apply-provides-acquisition-boundary.requirement.spec.md#every-apply-has-a-selected-content-boundary"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every apply has a selected-content boundary

## Statement

For every apply candidate, AXM shall provide an acquired-content context during the workspace transition, including candidates with no acquisition refs, so source-fetch adapters can refuse undeclared remote retrieval under the lock.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/apply-provides-acquisition-boundary`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Platform checks using example (per-change).

The real plan executor and transaction scope expose the acquired-content context seen by a closure whose plan names no external acquisitions.

## Verification

- [Platform checks in apply-provides-acquisition-boundary.test.ts](<../../packages/core/workspace-kernel/src/planning/plan/apply-provides-acquisition-boundary.test.ts>)

---

[View source](<../../specs/requirements/workspace/apply-provides-acquisition-boundary.requirement.spec.md#every-apply-has-a-selected-content-boundary>)
