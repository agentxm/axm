---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/locations/authorities-refuse-overlapping-physical-boundaries.requirement.spec.md#active-workspace-authorities-refuse-overlapping-physical-mutation-boundaries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Active workspace authorities refuse overlapping physical mutation boundaries

## Statement

Within a shared OS-principal coordination domain, AXM shall refuse a distinct active workspace authority before reading or mutating an overlapping physical boundary, including aliases and either parent/child admission order; retain exclusion through rollback; and allow unrelated boundaries to proceed independently.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/authorities-refuse-overlapping-physical-boundaries`.

## Evidence

Process checks using example (per-change).

Independent Node processes hold the published transaction and shared-file write boundary while another authority attempts a physically overlapping or independent write.

## Verification

- [Process checks in authorities-refuse-overlapping-physical-boundaries.test.ts](<../../packages/core/workspace-kernel/src/settlement/authorities-refuse-overlapping-physical-boundaries.test.ts>)

---

[View source](<../../specs/requirements/workspace/locations/authorities-refuse-overlapping-physical-boundaries.requirement.spec.md#active-workspace-authorities-refuse-overlapping-physical-mutation-boundaries>)
