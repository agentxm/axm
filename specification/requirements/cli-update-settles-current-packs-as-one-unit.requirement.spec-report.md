---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/settles-current-packs-as-one-unit.requirement.spec.md#update-judges-a-pack-and-its-members-as-a-unit"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update judges a Pack and its members as a unit

## Statement

When a selected Pack and its members retain their accepted identity, constraints, bindings and membership, including MCP connections, update and preview shall report one unchanged resolution with applicable warnings and release-age evidence without acquiring, exposing or inspecting installed outputs. A change to any member, manifest, withdrawal or relevant graph problem shall require planning with the affected owners. When a Registry Pack alone advances and live authorization suffices, planning shall show its intact, exactly matched member packages as unchanged and reuse them without extracting them again. The installed tree and shared output shall reflect the selected archive even when its version is unchanged. Preserve source authority, direct and shared dependencies and independent successes.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/settles-current-packs-as-one-unit`.

- [`cli/update/settles-current-entries-before-apply`](<cli-update-settles-current-entries-before-apply.requirement.spec-report.md>)

- [`cli/update/no-op-validates-current-observation-under-lock`](<cli-update-no-op-validates-current-observation-under-lock.requirement.spec-report.md>)

- [`cli/update/plans-coherent-groups-and-explains-blockers`](<cli-update-plans-coherent-groups-and-explains-blockers.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle, acquisition and settlement services read and mutate a native temporary workspace installed from a file Registry and an in-memory HTTP client; accepted rows, canonical packages and native projections are observed on disk.

## Verification

- [Platform checks in settles-current-packs-as-one-unit.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/settles-current-packs-as-one-unit.test.ts>)

---

[View source](<../../specs/requirements/cli/update/settles-current-packs-as-one-unit.requirement.spec.md#update-judges-a-pack-and-its-members-as-a-unit>)
