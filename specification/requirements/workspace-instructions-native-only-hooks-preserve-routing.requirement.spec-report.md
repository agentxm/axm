---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/instructions/native-only-hooks-preserve-routing.requirement.spec.md#native-hook-changes-preserve-existing-instruction-routing-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native Hook changes preserve existing instruction routing state

## Statement

A Hook transition shall preserve absent and preexisting instruction aliases; shared Rule and Knowledge instruction content changes shall reconcile their dependent aliases.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/instructions/native-only-hooks-preserve-routing`.

## Evidence

Platform checks using decision-table (per-change).

Real authored files and links establish whether projection application changes unrelated routing state.

## Verification

- [Platform checks in native-only-hooks-preserve-instruction-routing.test.ts](<../../packages/core/workspace-kernel/src/projection/instructions/native-only-hooks-preserve-instruction-routing.test.ts>)

---

[View source](<../../specs/requirements/workspace/instructions/native-only-hooks-preserve-routing.requirement.spec.md#native-hook-changes-preserve-existing-instruction-routing-state>)
