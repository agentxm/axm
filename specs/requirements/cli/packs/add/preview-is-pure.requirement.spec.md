---
type: requirement-spec
id: cli_packs_add_preview-is-pure
verification:
  - name: "Platform checks in add-to-pack-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-preview-is-pure.test.ts
---

# Pack add preview describes the dependency without changing any state

## Statement

When packs add runs in preview mode against an installed extension, it shall report the dependency it would record with a previewed outcome and shall not change the pack manifest, settings, the lockfile, or any installed content.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/packs/add/preview-is-pure`.

- [`cli/packs/add/records-member-as-pack-dependency`](records-member-as-pack-dependency.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Purity is a property of the membership use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
