---
type: requirement-spec
id: workspace_apply-provides-acquisition-boundary
verification:
  - name: "Platform checks in apply-provides-acquisition-boundary.test.ts"
    source: ../../../packages/core/workspace-kernel/src/planning/plan/apply-provides-acquisition-boundary.test.ts
---

# Every apply has a selected-content boundary

## Statement

For every apply candidate, AXM shall provide an acquired-content context during the workspace transition, including candidates with no acquisition refs, so source-fetch adapters can refuse undeclared remote retrieval under the lock.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/apply-provides-acquisition-boundary`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Platform checks using example (per-change).

The real plan executor and transaction scope expose the acquired-content context seen by a closure whose plan names no external acquisitions.
