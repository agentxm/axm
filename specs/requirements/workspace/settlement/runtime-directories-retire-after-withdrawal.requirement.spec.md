---
type: requirement-spec
id: workspace_settlement_runtime-directories-retire-after-withdrawal
verification:
  - name: "Platform checks in runtime-directories-retire-after-withdrawal.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/settlement/runtime-directories-retire-after-withdrawal.test.ts
---

# Runtime directory proof survives distinct admitted commands

## Statement

A transition shall persist exclusively created runtime directories in the existing container receipt store, and the final withdrawing command shall remove them only after admission releases and continuous identity plus empty-only removal proves safety.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/settlement/runtime-directories-retire-after-withdrawal`.

## Evidence

Platform checks using example (per-change).

Distinct live process-lock instances and real directory identities exercise proof transfer and finalizer cleanup.
