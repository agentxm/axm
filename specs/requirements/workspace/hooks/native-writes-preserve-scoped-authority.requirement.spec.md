---
type: requirement-spec
id: workspace_hooks_native-writes-preserve-scoped-authority
verification:
  - name: "Platform checks in native-hook-writes-preserve-authority.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/hooks/native-hook-writes-preserve-authority.test.ts
---

# Native Hook declarations select canonical script registrations

## Statement

AXM shall replace only command registrations whose parsed runtime script belongs to the declared canonical Hook package in the selected scope, shall preserve unrelated registrations and their ordering and untouched bytes, and shall refuse escaping aliases, overlapping declarations, or a whole-file grammar conflict before writing native configuration.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/hooks/native-writes-preserve-scoped-authority`.

- [`cli/install/preserves-unrelated-and-unowned-state`](../../cli/install/preserves-unrelated-and-unowned-state.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Real temporary files and aliases distinguish physical native writes from lexical declarations.
