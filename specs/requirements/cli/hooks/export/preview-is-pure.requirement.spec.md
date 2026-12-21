---
type: requirement-spec
id: cli_hooks_export_preview-is-pure
verification:
  - name: "Platform checks in export-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/hooks/export-preview-is-pure.test.ts
---

# Native Hook export preview changes no state

## Statement

Hook export preview shall validate the selected implementation and destination and describe the native bundle without executing package code or changing package content, workspace state, native registrations, or destination files.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/hooks/export/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

A real temporary project records every byte before and after the production export preview.
