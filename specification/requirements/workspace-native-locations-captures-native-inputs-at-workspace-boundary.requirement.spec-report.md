---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/native-locations/captures-native-inputs-at-workspace-boundary.requirement.spec.md#selected-workspaces-capture-native-directory-inputs-once"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Selected workspaces capture native directory inputs once

## Statement

AXM shall capture native directory overrides at the selected workspace boundary, share the captured values with readers and writers, and preserve configuration-source failures as typed failures before filesystem mutation.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/native-locations/captures-native-inputs-at-workspace-boundary`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in location-captures-native-inputs.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/workspace/location-captures-native-inputs.test.ts>)

---

[View source](<../../specs/requirements/workspace/native-locations/captures-native-inputs-at-workspace-boundary.requirement.spec.md#selected-workspaces-capture-native-directory-inputs-once>)
