---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/acquired-content-survives-confirmation.requirement.spec.md#verified-source-content-stays-scoped-across-delayed-confirmation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Verified source content stays scoped across delayed confirmation

## Statement

For an apply candidate requiring confirmation, AXM shall acquire its selected source content before prompting, retain that exact content while confirmation is pending, and release the temporary source tree on refusal without applying or reacquiring it.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/acquired-content-survives-confirmation`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Platform checks using example (per-change).

A controlled source provider and delayed confirmation port expose the temporary tree's lifetime, acquisition count, and absence of workspace mutation.

## Verification

- [Platform checks in acquired-content-survives-confirmation.test.ts](<../../packages/core/workspace-kernel/src/planning/plan/acquired-content-survives-confirmation.test.ts>)

---

[View source](<../../specs/requirements/workspace/acquired-content-survives-confirmation.requirement.spec.md#verified-source-content-stays-scoped-across-delayed-confirmation>)
