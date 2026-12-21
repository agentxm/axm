---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/acquisition-queue-is-bounded.requirement.spec.md#one-candidate-has-a-finite-source-acquisition-queue"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# One candidate has a finite source acquisition queue

## Statement

AXM shall deduplicate external source acquisitions and refuse a candidate whose distinct acquisition count exceeds a finite operation limit before fetching content or taking the workspace transition.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/acquisition-queue-is-bounded`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Platform checks using boundary-value, example (per-change).

A synthetic candidate's source refs make deduplication, the admitted queue length, and early refusal directly observable without network or workspace effects.

## Verification

- [Platform checks in acquisition-queue-is-bounded.test.ts](<../../packages/core/workspace-kernel/src/acquisition/acquisition-queue-is-bounded.test.ts>)

---

[View source](<../../specs/requirements/workspace/acquisition-queue-is-bounded.requirement.spec.md#one-candidate-has-a-finite-source-acquisition-queue>)
