---
type: requirement-spec
id: workspace_native-locations_resolves-declared-scope-and-captured-inputs
verification:
  - name: "Memory checks in scoped-native-readers.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/agent-adapters/agents/scoped-native-readers.test.ts
---

# Native readers resolve only explicit scoped locations

## Statement

AXM shall resolve native reader declarations independently of writer support, use the selected captured root for each scope, leave missing user locations unverified, and share captured directory overrides between writers and readers without asserting native runtime availability.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/native-locations/resolves-declared-scope-and-captured-inputs`.

## Evidence

Memory checks using example (per-change).
