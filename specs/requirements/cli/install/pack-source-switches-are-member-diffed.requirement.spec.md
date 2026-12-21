---
type: requirement-spec
id: cli_install_pack-source-switches-are-member-diffed
verification:
  - name: "Platform checks in pack-source-switches-are-member-diffed.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/pack-source-switches-are-member-diffed.test.ts
---

# Pack authority switches are atomic member-diffed reinstalls

## Statement

When install resolves an accepted Pack identity from another source authority, it shall preview every member as added, removed, retained, source-changed, version-changed, or unchanged with prior and target authority evidence; apply the target manifest as one atomic graph transition; retain a dropped member that is also desired directly; and leave the prior graph unchanged when any target member cannot resolve.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/pack-source-switches-are-member-diffed`.

- [`cli/install/source-switches-are-previewed-and-atomic`](source-switches-are-previewed-and-atomic.requirement.spec.md)

## Evidence

Platform checks using example, state-transition, invariant (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
