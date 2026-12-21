---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/adopt/preview-is-pure.requirement.spec.md#adopt-preview-describes-the-authorship-transition-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Adopt preview describes the authorship transition without changing any state

## Statement

When adopt runs in preview mode against a canonical extension the workspace could author, or an undeclared authored extension it could declare in place, it shall report the adoption it would apply with a previewed outcome and shall not move the package, create authored content, realize projections, or change settings or the lockfile.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/adopt/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Purity is a property of the adoption use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write — and every move — that could have happened.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/adopt/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/adopt/preview-is-pure.requirement.spec.md#adopt-preview-describes-the-authorship-transition-without-changing-any-state>)
