---
type: requirement-spec
id: workspace_locations_withdraws-native-artifact-parents
verification:
  - name: "Platform checks in withdraws-native-artifact-parents.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/reconciliation/withdraws-native-artifact-parents.test.ts
---

# Native artifact cleanup retires only proven empty created parents

## Statement

When desired-state or membership reconciliation withdraws an owned Skill or Subagent artifact, AXM shall retire its proven empty created ancestors while preserving preexisting directories and foreign children.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/withdraws-native-artifact-parents`.

## Evidence

Platform checks using example, decision-table (per-change).

Real links, directories and persisted receipts distinguish exact created-container withdrawal from unowned ancestor deletion.
