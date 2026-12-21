---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/fork/preview-is-pure.requirement.spec.md#fork-preview-describes-the-new-authored-extension-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Fork preview describes the new authored extension without changing any state

## Statement

When fork runs in preview mode against a resolvable source extension, it shall report the authored extension it would create with a previewed outcome and shall not create authored content or change settings, the lockfile, or the source extension.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/fork/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Purity is a property of the fork use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/fork/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/fork/preview-is-pure.requirement.spec.md#fork-preview-describes-the-new-authored-extension-without-changing-any-state>)
