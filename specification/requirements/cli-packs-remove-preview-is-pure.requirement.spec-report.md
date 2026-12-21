---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/packs/remove/preview-is-pure.requirement.spec.md#pack-remove-preview-describes-the-removal-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack remove preview describes the removal without changing any state

## Statement

When packs remove runs in preview mode against a recorded member, it shall report the dependency it would remove with a previewed outcome and shall not change the pack manifest, settings, the lockfile, or any installed content.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/packs/remove/preview-is-pure`.

- [`cli/packs/add/records-member-as-pack-dependency`](<cli-packs-add-records-member-as-pack-dependency.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Purity is a property of the membership use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.

## Verification

- [Platform checks in remove-from-pack-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/pack-membership/remove-from-pack-preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/packs/remove/preview-is-pure.requirement.spec.md#pack-remove-preview-describes-the-removal-without-changing-any-state>)
