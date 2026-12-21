---
type: requirement-spec
id: workspace_agent-outcomes_reference-native-units-by-address
verification:
  - name: "Memory checks in agent-outcomes-reference-native-units-by-address.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/operations/agent-outcomes-reference-native-units-by-address.test.ts
---

# Agent output statuses reference native units by scope and structured address

## Statement

An agent output status that refers to native ownership units shall identify each unit through a collection of references containing its project or user scope and structured entry, file, key-path, or region address, preserving selector boundaries without requiring a second JSON parse.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/agent-outcomes/reference-native-units-by-address`.

## Evidence

Memory checks using decision-table (per-change).
