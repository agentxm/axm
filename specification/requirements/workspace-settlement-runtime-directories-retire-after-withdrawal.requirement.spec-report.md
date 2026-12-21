---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/settlement/runtime-directories-retire-after-withdrawal.requirement.spec.md#runtime-directory-proof-survives-distinct-admitted-commands"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Runtime directory proof survives distinct admitted commands

## Statement

A transition shall persist exclusively created runtime directories in the existing container receipt store, and the final withdrawing command shall remove them only after admission releases and continuous identity plus empty-only removal proves safety.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/settlement/runtime-directories-retire-after-withdrawal`.

## Evidence

Platform checks using example (per-change).

Distinct live process-lock instances and real directory identities exercise proof transfer and finalizer cleanup.

## Verification

- [Platform checks in runtime-directories-retire-after-withdrawal.test.ts](<../../packages/core/workspace-kernel/src/settlement/runtime-directories-retire-after-withdrawal.test.ts>)

---

[View source](<../../specs/requirements/workspace/settlement/runtime-directories-retire-after-withdrawal.requirement.spec.md#runtime-directory-proof-survives-distinct-admitted-commands>)
