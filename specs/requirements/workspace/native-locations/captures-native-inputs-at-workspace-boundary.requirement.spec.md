---
type: requirement-spec
id: workspace_native-locations_captures-native-inputs-at-workspace-boundary
verification:
  - name: "Memory checks in location-captures-native-inputs.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/workspace/location-captures-native-inputs.test.ts
---

# Selected workspaces capture native directory inputs once

## Statement

AXM shall capture native directory overrides at the selected workspace boundary, share the captured values with readers and writers, and preserve configuration-source failures as typed failures before filesystem mutation.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/native-locations/captures-native-inputs-at-workspace-boundary`.

## Evidence

Memory checks using example (per-change).
