---
type: requirement-spec
id: cli_hooks_import_preview-is-pure
verification:
  - name: "Platform checks in hooks-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/import/hooks-preview-is-pure.test.ts
---

# Native Hook import preview changes no state

## Statement

Hook import preview shall validate the native source and describe the inactive authored extension without executing package code or changing native source, settings, accepted state, authored content, or agent configuration.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/hooks/import/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

A real temporary project records every byte before and after the production import preview.
