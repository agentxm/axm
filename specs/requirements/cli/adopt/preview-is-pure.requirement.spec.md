---
type: requirement-spec
id: cli_adopt_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/adopt/preview-is-pure.test.ts
---

# Adopt preview describes the authorship transition without changing any state

## Statement

When adopt runs in preview mode against a canonical extension the workspace could author, or an undeclared authored extension it could declare in place, it shall report the adoption it would apply with a previewed outcome and shall not move the package, create authored content, realize projections, or change settings or the lockfile.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/adopt/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Purity is a property of the adoption use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write — and every move — that could have happened.
