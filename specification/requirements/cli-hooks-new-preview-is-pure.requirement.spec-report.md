---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/new/preview-is-pure.requirement.spec.md#hook-creation-preview-describes-the-scaffold-without-creating-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Hook creation preview describes the scaffold without creating any state

## Statement

When hook creation is previewed for an owner the workspace authors, it shall report the manifest, entrypoint, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or agent hook configurations; a previewed creation the workspace refuses shall likewise change nothing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/hooks/new/preview-is-pure`.

- `cli/hooks/new/creates-enabled-workspace-content`

## Evidence

Platform checks using example (per-change).

Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/create/hooks/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/new/preview-is-pure.requirement.spec.md#hook-creation-preview-describes-the-scaffold-without-creating-any-state>)
