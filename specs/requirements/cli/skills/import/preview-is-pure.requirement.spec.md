---
type: requirement-spec
id: cli_skills_import_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/import/skills/preview-is-pure.test.ts
---

# Skill import preview describes the conversion without changing any state

## Statement

When skills import runs in preview mode against a native skill, it shall report the managed extension it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, agent projections, or the native source.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/skills/import/preview-is-pure`.

- [`apps/cli-e2e/src/fork-import.e2e.test.ts`](../../../../../apps/cli-e2e/src/fork-import.e2e.test.ts)

## Evidence

Platform checks using example (per-change).

Purity is a property of the import use case: a preview stages the converted package into a temporary directory and returns before the workspace transaction opens, so a real project directory observes both that nothing under the workspace moved and that the native document is byte-identical.
