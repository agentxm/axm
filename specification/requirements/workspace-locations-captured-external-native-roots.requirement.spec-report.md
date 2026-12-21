---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/locations/captured-external-native-roots.requirement.spec.md#explicit-captured-user-roots-grant-bounded-physical-native-authority"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Explicit captured user roots grant bounded physical native authority

## Statement

A documented user native root captured outside the home directory shall permit its bounded native mutations and exact eligible withdrawal, while root retargeting, independent workspace claims, undeclared siblings, and missing ancestors beyond that root shall be refused; foreign entries and rollback identities shall be preserved.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/captured-external-native-roots`.

## Evidence

Platform checks using example, decision-table (per-change).

Real directories, aliases, and admitted transactions distinguish root selection from arbitrary filesystem authority.

## Verification

- [Platform checks in captured-external-native-roots.test.ts](<../../packages/core/workspace-kernel/src/projection/captured-external-native-roots.test.ts>)

---

[View source](<../../specs/requirements/workspace/locations/captured-external-native-roots.requirement.spec.md#explicit-captured-user-roots-grant-bounded-physical-native-authority>)
