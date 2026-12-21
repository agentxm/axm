---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/locations/resolution-cost-follows-path-depth.requirement.spec.md#native-path-inspection-avoids-unrelated-ancestor-entries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native path inspection avoids unrelated ancestor entries

## Statement

When the selected filesystem provides authoritative canonical spelling, AXM shall resolve native paths without enumerating unrelated ancestor entries, bound repeated root resolutions to one per container identity capture, and obtain fresh observations on the next capture or admission.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Platform reach](<../goals.md#platform-reach>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/resolution-cost-follows-path-depth`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in resolution-cost-follows-path-depth.test.ts](<../../packages/core/workspace-kernel/src/locations/resolution-cost-follows-path-depth.test.ts>)

## Related specifications

**Quality attribute**

- [Performance](<../quality/performance/performance.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/workspace/locations/resolution-cost-follows-path-depth.requirement.spec.md#native-path-inspection-avoids-unrelated-ancestor-entries>)
