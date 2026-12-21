---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/instructions/respects-native-authority-and-observation.requirement.spec.md#instruction-projections-remain-within-their-observed-native-authority"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Instruction projections remain within their observed native authority

## Statement

AXM shall bound instruction reads and mutations to the selected native authority, prove immediate alias ownership, and preserve changes made after its observation.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/instructions/respects-native-authority-and-observation`.

## Evidence

Platform checks using example (per-change).

Real filesystem aliases and foreign edits expose unsafe native instruction reads and writes.

## Verification

- [Platform checks in native-instruction-boundaries.test.ts](<../../packages/core/workspace-kernel/src/projection/instructions/native-instruction-boundaries.test.ts>)

---

[View source](<../../specs/requirements/workspace/instructions/respects-native-authority-and-observation.requirement.spec.md#instruction-projections-remain-within-their-observed-native-authority>)
