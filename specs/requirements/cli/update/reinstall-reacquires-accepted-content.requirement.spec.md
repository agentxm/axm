---
type: requirement-spec
id: cli_update_reinstall-reacquires-accepted-content
verification:
  - name: "Platform checks in reinstall-reacquires-accepted-content.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/reinstall-reacquires-accepted-content.test.ts
---

# Update reinstall reacquires an accepted source without bypassing selection policies

## Statement

Root and typed updates with --reinstall shall reacquire already accepted external content even when its selected version is unchanged, for all seven extension types. Ordinary updates shall report unchanged resolutions without inspecting installed outputs. Reinstall shall preserve a present but inconsistent accepted tree and require recovery before replacement. Reinstall preview shall describe the same acquisition without writing workspace state. Preview and apply shall expose any known selection failure with its cause. A reinstall shall preserve desired constraints and Pack ownership, remain subject to release-age and publisher approval policies, and reject a candidate made stale by intervening material changes without overwriting them.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/reinstall-reacquires-accepted-content`.

## Evidence

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
