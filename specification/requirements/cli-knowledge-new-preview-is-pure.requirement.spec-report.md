---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/new/preview-is-pure.requirement.spec.md#knowledge-bundle-creation-preview-describes-the-scaffold-without-creating-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Knowledge bundle creation preview describes the scaffold without creating any state

## Statement

When knowledge bundle creation is previewed, it shall report the manifest, bundle index, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, or canonical content; a previewed creation refused because the name is already authored shall likewise change nothing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/knowledge/new/preview-is-pure`.

- [`cli/knowledge/new/creates-enabled-workspace-content`](<cli-knowledge-new-creates-enabled-workspace-content.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/create/knowledge/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/new/preview-is-pure.requirement.spec.md#knowledge-bundle-creation-preview-describes-the-scaffold-without-creating-any-state>)
