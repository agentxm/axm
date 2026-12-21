---
type: requirement-spec
id: cli_update_no-op-validates-current-observation-under-lock
verification:
  - name: "Platform checks in no-op-validates-current-observation-under-lock.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/no-op-validates-current-observation-under-lock.test.ts
---

# Update validates the facts used to report an unchanged resolution

## Statement

A change to accepted resolution or declared intent after preparation shall invalidate an update candidate under the lock. Edits confined to unrelated canonical content, native outputs or instruction routes shall be preserved and shall not invalidate an unchanged resolution.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/no-op-validates-current-observation-under-lock`.

- [`cli/update/settles-current-entries-before-apply`](settles-current-entries-before-apply.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production planning, validation under the workspace lock and settlement services read a native temporary workspace installed from a file Registry; the change is made on disk between planning and apply and the snapshot observes that nothing was written.
