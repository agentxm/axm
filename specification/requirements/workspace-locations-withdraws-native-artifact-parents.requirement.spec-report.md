---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/locations/withdraws-native-artifact-parents.requirement.spec.md#native-artifact-cleanup-retires-only-proven-empty-created-parents"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native artifact cleanup retires only proven empty created parents

## Statement

When desired-state or membership reconciliation withdraws an owned Skill or Subagent artifact, AXM shall retire its proven empty created ancestors while preserving preexisting directories and foreign children.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/withdraws-native-artifact-parents`.

## Evidence

Platform checks using example, decision-table (per-change).

Real links, directories and persisted receipts distinguish exact created-container withdrawal from unowned ancestor deletion.

## Verification

- [Platform checks in withdraws-native-artifact-parents.test.ts](<../../packages/core/workspace-kernel/src/reconciliation/withdraws-native-artifact-parents.test.ts>)

---

[View source](<../../specs/requirements/workspace/locations/withdraws-native-artifact-parents.requirement.spec.md#native-artifact-cleanup-retires-only-proven-empty-created-parents>)
