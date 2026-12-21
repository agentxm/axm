---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/reports-deprecation-guidance.requirement.spec.md#deprecation-listings-report-available-replacement-guidance"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Deprecation listings report available replacement guidance

## Statement

When listing deprecated installations, AXM shall return the Registry’s deprecation reason, notes, and replacement availability for each matching installation.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/reports-deprecation-guidance`.

- `apps/cli/src/root/list/command.test.ts`

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](<../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in reports-deprecation-guidance.test.ts](<../../packages/core/workspace-features/src/inspection/extension-list/reports-deprecation-guidance.test.ts>)

---

[View source](<../../specs/requirements/cli/list/reports-deprecation-guidance.requirement.spec.md#deprecation-listings-report-available-replacement-guidance>)
