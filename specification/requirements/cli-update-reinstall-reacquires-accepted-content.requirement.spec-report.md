---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/reinstall-reacquires-accepted-content.requirement.spec.md#update-reinstall-reacquires-an-accepted-source-without-bypassing-selection-policies"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update reinstall reacquires an accepted source without bypassing selection policies

## Statement

Root and typed updates with --reinstall shall reacquire already accepted external content even when its selected version is unchanged, for all seven extension types. Ordinary updates shall report unchanged resolutions without inspecting installed outputs. Reinstall shall preserve a present but inconsistent accepted tree and require recovery before replacement. Reinstall preview shall describe the same acquisition without writing workspace state. Preview and apply shall expose any known selection failure with its cause. A reinstall shall preserve desired constraints and Pack ownership, remain subject to release-age and publisher approval policies, and reject a candidate made stale by intervening material changes without overwriting them.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/reinstall-reacquires-accepted-content`.

## Evidence

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in reinstall-reacquires-accepted-content.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/reinstall-reacquires-accepted-content.test.ts>)

---

[View source](<../../specs/requirements/cli/update/reinstall-reacquires-accepted-content.requirement.spec.md#update-reinstall-reacquires-an-accepted-source-without-bypassing-selection-policies>)
