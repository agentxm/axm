---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/materialization/planning-observations-use-current-phase.requirement.spec.md#planning-consumers-share-the-executing-phases-observations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Planning consumers share the executing phase's observations

## Statement

Planning consumers shall consume the executing workspace phase's stable document and desired-state observations, sharing equivalent reads with their caller and observing fresh inputs in a subsequent phase.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/materialization/planning-observations-use-current-phase`.

## Evidence

Platform checks using example (per-change).

Production workspace readers and invariant evaluation share real filesystem documents across registered participant ports; no mutation or remote publication is exercised.

## Verification

- [Platform checks in planning-observations-use-current-phase.test.ts](<../../packages/core/workspace-kernel/src/materialization/planning-observations-use-current-phase.test.ts>)

---

[View source](<../../specs/requirements/workspace/materialization/planning-observations-use-current-phase.requirement.spec.md#planning-consumers-share-the-executing-phases-observations>)
