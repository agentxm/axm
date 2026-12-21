---
type: requirement-spec
id: cli_version_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/version/preview-is-pure.test.ts
---

# Version preview describes the manifest bump without changing any state

## Statement

When version runs in preview mode against a workspace-authored extension, it shall report the version it would record with a previewed outcome and shall not change the manifest, settings, the lockfile, or any other authored content.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/version/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Purity is a property of the version use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
