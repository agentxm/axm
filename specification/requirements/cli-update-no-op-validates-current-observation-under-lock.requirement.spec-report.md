---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/no-op-validates-current-observation-under-lock.requirement.spec.md#update-validates-the-facts-used-to-report-an-unchanged-resolution"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update validates the facts used to report an unchanged resolution

## Statement

A change to accepted resolution or declared intent after preparation shall invalidate an update candidate under the lock. Edits confined to unrelated canonical content, native outputs or instruction routes shall be preserved and shall not invalidate an unchanged resolution.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/no-op-validates-current-observation-under-lock`.

- [`cli/update/settles-current-entries-before-apply`](<cli-update-settles-current-entries-before-apply.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production planning, validation under the workspace lock and settlement services read a native temporary workspace installed from a file Registry; the change is made on disk between planning and apply and the snapshot observes that nothing was written.

## Verification

- [Platform checks in no-op-validates-current-observation-under-lock.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/no-op-validates-current-observation-under-lock.test.ts>)

---

[View source](<../../specs/requirements/cli/update/no-op-validates-current-observation-under-lock.requirement.spec.md#update-validates-the-facts-used-to-report-an-unchanged-resolution>)
