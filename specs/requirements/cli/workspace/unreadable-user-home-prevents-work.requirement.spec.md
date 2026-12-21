---
type: requirement-spec
id: cli_workspace_unreadable-user-home-prevents-work
verification:
  - name: "Memory checks in unreadable-user-home-prevents-work.test.ts"
    source: ../../../../packages/core/workspace-features/src/configuration/setup/unreadable-user-home-prevents-work.test.ts
---

# Unreadable user-home configuration blocks workspace work

## Statement

When AXM's user-home configuration source cannot be read, workspace location and setup preparation shall return the configuration failure before inspecting or modifying workspace files, without falling back to a different user home.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/workspace/unreadable-user-home-prevents-work`.

## Evidence

Memory checks using decision-table, example (per-change).
