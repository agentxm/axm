---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/rules/new/preview-is-pure.requirement.spec.md#rule-creation-preview-describes-the-scaffold-without-creating-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Rule creation preview describes the scaffold without creating any state

## Statement

When rule creation is previewed for an owner the workspace authors, it shall report the manifest, body, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or the shared instruction surface; a previewed creation the workspace refuses shall likewise change nothing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/rules/new/preview-is-pure`.

- [`cli/rules/new/creates-enabled-workspace-content`](<cli-rules-new-creates-enabled-workspace-content.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/create/instructions/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/rules/new/preview-is-pure.requirement.spec.md#rule-creation-preview-describes-the-scaffold-without-creating-any-state>)
