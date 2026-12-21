---
type: requirement-spec
id: workspace_instructions_respects-native-authority-and-observation
verification:
  - name: "Platform checks in native-instruction-boundaries.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/instructions/native-instruction-boundaries.test.ts
---

# Instruction projections remain within their observed native authority

## Statement

AXM shall bound instruction reads and mutations to the selected native authority, prove immediate alias ownership, and preserve changes made after its observation.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/instructions/respects-native-authority-and-observation`.

## Evidence

Platform checks using example (per-change).

Real filesystem aliases and foreign edits expose unsafe native instruction reads and writes.
