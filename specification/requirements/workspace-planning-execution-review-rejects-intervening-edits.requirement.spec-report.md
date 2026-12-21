---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/planning/execution-review-rejects-intervening-edits.requirement.spec.md#execution-review-verifies-current-physical-inputs-independently"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Execution review verifies current physical inputs independently

## Statement

Execution candidate preparation shall independently observe physical inputs before and after external execution review and refuse a candidate whose inputs change during that review, including when preparation runs inside a cached observation phase.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/planning/execution-review-rejects-intervening-edits`.

## Evidence

Platform checks using example (per-change).

Production candidate preparation and workspace readers use real files; filesystem and source-provider ports deterministically introduce an external script edit during review. Registry transport is substituted; no apply or remote acquisition is exercised.

## Verification

- [Platform checks in execution-review-rejects-intervening-edits.test.ts](<../../packages/core/workspace-kernel/src/planning/plan/execution-review-rejects-intervening-edits.test.ts>)

---

[View source](<../../specs/requirements/workspace/planning/execution-review-rejects-intervening-edits.requirement.spec.md#execution-review-verifies-current-physical-inputs-independently>)
