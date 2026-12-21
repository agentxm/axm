---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/locations/settlement-protects-physical-boundaries-once.requirement.spec.md#settlement-protects-each-physical-boundary-and-preserves-foreign-changes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Settlement protects each physical boundary and preserves foreign changes

## Statement

AXM shall restore a failed closure's physical preimages once, coalescing aliases and overlapping boundaries, only while each boundary still matches AXM's observed postimage, verifying file publications against the writer's intended whole bytes and pre-publication entry identity before recording them, and shall preserve divergent foreign state with recovery evidence.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/settlement-protects-physical-boundaries-once`.

## Evidence

Platform checks using example (per-change).

Real temporary files and aliases expose duplicate snapshots and foreign changes during failure restoration.

## Verification

- [Platform checks in settlement-protects-physical-boundaries-once.test.ts](<../../packages/core/workspace-kernel/src/settlement/settlement-protects-physical-boundaries-once.test.ts>)

---

[View source](<../../specs/requirements/workspace/locations/settlement-protects-physical-boundaries-once.requirement.spec.md#settlement-protects-each-physical-boundary-and-preserves-foreign-changes>)
