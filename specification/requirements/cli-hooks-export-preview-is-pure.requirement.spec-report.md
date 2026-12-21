---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/export/preview-is-pure.requirement.spec.md#native-hook-export-preview-changes-no-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native Hook export preview changes no state

## Statement

Hook export preview shall validate the selected implementation and destination and describe the native bundle without executing package code or changing package content, workspace state, native registrations, or destination files.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/hooks/export/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

A real temporary project records every byte before and after the production export preview.

## Verification

- [Platform checks in export-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/hooks/export-preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/export/preview-is-pure.requirement.spec.md#native-hook-export-preview-changes-no-state>)
