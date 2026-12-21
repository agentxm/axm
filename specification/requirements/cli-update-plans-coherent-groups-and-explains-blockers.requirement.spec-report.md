---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/plans-coherent-groups-and-explains-blockers.requirement.spec.md#a-workspace-update-settles-related-pack-changes-together-and-names-what-a-refusal-prevented"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A workspace update settles related Pack changes together and names what a refusal prevented

## Statement

A workspace update shall plan selected Packs that share a member as one group against the same proposed graph, refuse a group whose constraints cannot be satisfied — a direct declaration of a shared member contributing its range like any Pack — before it writes anything, and report every selected Pack and directly declared member that refusal prevented together with every constraint that decided it, while a group that shares no member with a refused one remains free to settle and stays committed. Candidate validation or member-selection failures shall refuse their connected group without aborting unrelated work; aggregate projections shall retain the accepted content of refused groups.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/plans-coherent-groups-and-explains-blockers`.

- [`cli/update/advances-resolution-within-intent`](<cli-update-advances-resolution-within-intent.requirement.spec-report.md>)

- [`cli/mutations-are-closure-atomic`](<cli-mutations-are-closure-atomic.requirement.spec-report.md>)

- [`workspace/desired-state/effective-constraint-has-one-owner`](<workspace-desired-state-effective-constraint-has-one-owner.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Open questions

Whether a blocked group should also report the newest Pack version it could have selected, which cli/update/explains-excluded-newer-versions owns separately.

## Verification

- [Platform checks in plans-coherent-groups-and-explains-blockers.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/plans-coherent-groups-and-explains-blockers.test.ts>)

---

[View source](<../../specs/requirements/cli/update/plans-coherent-groups-and-explains-blockers.requirement.spec.md#a-workspace-update-settles-related-pack-changes-together-and-names-what-a-refusal-prevented>)
