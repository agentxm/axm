---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/instructions/withdraws-new-containers-exactly.requirement.spec.md#new-instruction-routing-leaves-bounded-removable-scaffolding"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# New instruction routing leaves bounded removable scaffolding

## Statement

Withdrawing a newly introduced instruction route shall restore the authored ignore-file baseline and remove only continuously proven empty native directories, preserving foreign additions and preexisting directories.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/instructions/withdraws-new-containers-exactly`.

## Evidence

Platform checks using example (per-change).

Real entry identities distinguish introduced containers from recreated or preexisting directories.

## Verification

- [Platform checks in withdraws-new-instruction-containers-exactly.test.ts](<../../packages/core/workspace-kernel/src/projection/instructions/withdraws-new-instruction-containers-exactly.test.ts>)

---

[View source](<../../specs/requirements/workspace/instructions/withdraws-new-containers-exactly.requirement.spec.md#new-instruction-routing-leaves-bounded-removable-scaffolding>)
