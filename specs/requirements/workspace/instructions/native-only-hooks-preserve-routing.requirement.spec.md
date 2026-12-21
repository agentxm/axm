---
type: requirement-spec
id: workspace_instructions_native-only-hooks-preserve-routing
verification:
  - name: "Platform checks in native-only-hooks-preserve-instruction-routing.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/instructions/native-only-hooks-preserve-instruction-routing.test.ts
---

# Native Hook changes preserve existing instruction routing state

## Statement

A Hook transition shall preserve absent and preexisting instruction aliases; shared Rule and Knowledge instruction content changes shall reconcile their dependent aliases.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/instructions/native-only-hooks-preserve-routing`.

## Evidence

Platform checks using decision-table (per-change).

Real authored files and links establish whether projection application changes unrelated routing state.
