---
type: requirement-spec
id: workspace_instructions_withdraws-new-containers-exactly
verification:
  - name: "Platform checks in withdraws-new-instruction-containers-exactly.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/instructions/withdraws-new-instruction-containers-exactly.test.ts
---

# New instruction routing leaves bounded removable scaffolding

## Statement

Withdrawing a newly introduced instruction route shall restore the authored ignore-file baseline and remove only continuously proven empty native directories, preserving foreign additions and preexisting directories.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/instructions/withdraws-new-containers-exactly`.

## Evidence

Platform checks using example (per-change).

Real entry identities distinguish introduced containers from recreated or preexisting directories.
