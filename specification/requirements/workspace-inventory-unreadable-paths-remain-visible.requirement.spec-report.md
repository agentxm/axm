---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace-inventory/unreadable-paths-remain-visible.requirement.spec.md#incomplete-workspace-observations-identify-unreadable-paths"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Incomplete workspace observations identify unreadable paths

## Statement

When filesystem access prevents observing part of a workspace, its inventory shall retain healthy observations and report a diagnostic identifying the unreadable path.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace-inventory/unreadable-paths-remain-visible`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in workspace-inventory-reports-unreadable-paths.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/observed/workspace-inventory-reports-unreadable-paths.test.ts>)

---

[View source](<../../specs/requirements/workspace-inventory/unreadable-paths-remain-visible.requirement.spec.md#incomplete-workspace-observations-identify-unreadable-paths>)
