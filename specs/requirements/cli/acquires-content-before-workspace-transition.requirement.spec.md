---
type: requirement-spec
id: cli_acquires-content-before-workspace-transition
verification:
  - name: "Process checks in acquires-content-before-workspace-transition.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/acquires-content-before-workspace-transition.e2e.test.ts
---

# A workspace transition never waits for remote package bytes

## Statement

For an install or configured sync, AXM shall acquire remote package content before holding the workspace transition, so no Registry archive or Git fetch request occurs while that transition is held.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/acquires-content-before-workspace-transition`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Process checks using example (per-change).

The real CLI process and controlled Registry and Git transports make each remote request and the on-disk workspace lock observable at the same instant.
