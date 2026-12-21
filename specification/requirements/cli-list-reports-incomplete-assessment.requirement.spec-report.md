---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/reports-incomplete-assessment.requirement.spec.md#list-reports-incomplete-registry-assessment"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# List reports incomplete Registry assessment

## Statement

When requested Registry assessment cannot obtain current metadata or requires archive contents to establish compatibility, AXM shall retain the affected installation with an unknown assessment and its reason, count it as unknown in coverage, and preserve independently assessed results without presenting unavailable evidence as current or active. Coverage shall partition applicable subjects into checked and unknown; inline configuration has no external release and is not applicable. Filter summaries shall count confirmed matches separately from unknown results.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/reports-incomplete-assessment`.

- `apps/cli/src/root/list/command.test.ts`

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](<../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts>)
- Supersedes `cli/list/fails-when-registry-assessment-fails`.

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in reports-incomplete-assessment.test.ts](<../../packages/core/workspace-features/src/inspection/extension-list/reports-incomplete-assessment.test.ts>)

---

[View source](<../../specs/requirements/cli/list/reports-incomplete-assessment.requirement.spec.md#list-reports-incomplete-registry-assessment>)
