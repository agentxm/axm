---
type: requirement-spec
id: workspace_materialization_planning-observations-use-current-phase
verification:
  - name: "Platform checks in planning-observations-use-current-phase.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/materialization/planning-observations-use-current-phase.test.ts
---

# Planning consumers share the executing phase's observations

## Statement

Planning consumers shall consume the executing workspace phase's stable document and desired-state observations, sharing equivalent reads with their caller and observing fresh inputs in a subsequent phase.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/materialization/planning-observations-use-current-phase`.

## Evidence

Platform checks using example (per-change).

Production workspace readers and invariant evaluation share real filesystem documents across registered participant ports; no mutation or remote publication is exercised.
