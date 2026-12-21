---
type: requirement-spec
id: workspace_acquisition-queue-is-bounded
verification:
  - name: "Platform checks in acquisition-queue-is-bounded.test.ts"
    source: ../../../packages/core/workspace-kernel/src/acquisition/acquisition-queue-is-bounded.test.ts
---

# One candidate has a finite source acquisition queue

## Statement

AXM shall deduplicate external source acquisitions and refuse a candidate whose distinct acquisition count exceeds a finite operation limit before fetching content or taking the workspace transition.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/acquisition-queue-is-bounded`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Platform checks using boundary-value, example (per-change).

A synthetic candidate's source refs make deduplication, the admitted queue length, and early refusal directly observable without network or workspace effects.
