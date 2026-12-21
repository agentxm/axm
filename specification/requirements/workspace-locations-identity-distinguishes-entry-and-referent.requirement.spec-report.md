---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/locations/identity-distinguishes-entry-and-referent.requirement.spec.md#physical-location-identity-distinguishes-an-entry-from-its-referent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Physical location identity distinguishes an entry from its referent

## Statement

AXM shall coalesce aliases of one native entry while preserving distinct leaf links, attribute listings to the directory the native filesystem reads, recognize a linked axm.json as a foreign workspace marker only while its target exists, refuse physical escapes and conflicting workspace authorities before mutation, and prohibit overlapping source and output trees.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/identity-distinguishes-entry-and-referent`.

## Evidence

Platform checks using example (per-change).

Real temporary directories and links establish entry identity, containment, and independent workspace boundaries.

## Verification

- [Platform checks in identity-distinguishes-entry-and-referent.test.ts](<../../packages/core/workspace-kernel/src/locations/identity-distinguishes-entry-and-referent.test.ts>)

---

[View source](<../../specs/requirements/workspace/locations/identity-distinguishes-entry-and-referent.requirement.spec.md#physical-location-identity-distinguishes-an-entry-from-its-referent>)
