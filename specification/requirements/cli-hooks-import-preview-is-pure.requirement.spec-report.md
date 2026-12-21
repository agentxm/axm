---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/import/preview-is-pure.requirement.spec.md#native-hook-import-preview-changes-no-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native Hook import preview changes no state

## Statement

Hook import preview shall validate the native source and describe the inactive authored extension without executing package code or changing native source, settings, accepted state, authored content, or agent configuration.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/hooks/import/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

A real temporary project records every byte before and after the production import preview.

## Verification

- [Platform checks in hooks-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/import/hooks-preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/import/preview-is-pure.requirement.spec.md#native-hook-import-preview-changes-no-state>)
