---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-missing-settings-as-finding.requirement.spec.md#lint-reports-a-folder-without-workspace-settings-instead-of-refusing-to-run"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint reports a folder without workspace settings instead of refusing to run

## Statement

When the selected scope has no workspace settings, lint shall complete and report the missing settings file as an error under workspace/initialized alongside its other findings, and shall not create the settings file.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-missing-settings-as-finding`.

- [`apps/cli-e2e/src/cli-commands/lint/command.e2e.ts`](<../../apps/cli-e2e/src/cli-commands/lint/command.e2e.ts>)

## Evidence

Platform checks using example (per-change).

A missing settings file is a real absence in a folder on disk; the lint feature over live workspace services decides whether the run completes and what it reports.

## Verification

- [Platform checks in reports-missing-settings-as-finding.test.ts](<../../packages/core/workspace-features/src/linting/run/reports-missing-settings-as-finding.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-missing-settings-as-finding.requirement.spec.md#lint-reports-a-folder-without-workspace-settings-instead-of-refusing-to-run>)
