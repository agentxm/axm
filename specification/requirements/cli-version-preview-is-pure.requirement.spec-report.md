---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/version/preview-is-pure.requirement.spec.md#version-preview-describes-the-manifest-bump-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Version preview describes the manifest bump without changing any state

## Statement

When version runs in preview mode against a workspace-authored extension, it shall report the version it would record with a previewed outcome and shall not change the manifest, settings, the lockfile, or any other authored content.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/version/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Purity is a property of the version use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/version/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/version/preview-is-pure.requirement.spec.md#version-preview-describes-the-manifest-bump-without-changing-any-state>)
