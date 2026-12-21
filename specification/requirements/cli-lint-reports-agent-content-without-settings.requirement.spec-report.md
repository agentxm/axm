---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-agent-content-without-settings.requirement.spec.md#lint-reports-agent-content-in-a-project-folder-without-workspace-settings"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint reports agent content in a project folder without workspace settings

## Statement

When a project folder that is not the user home has no project workspace settings, lint shall report one warning per agent instruction file and per non-empty agent output directory under workspace/agent-content-has-settings naming its path, its entry count, and the agents that read it, as facts without commands; a folder with settings, or the user home itself, shall produce no such finding.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-agent-content-without-settings`.

## Evidence

Platform checks using example, decision-table (per-change).

Agent content and missing settings are real files in a project folder on disk, decided against a separate user home; production lint observes them without creating settings.

## Verification

- [Platform checks in reports-agent-content-without-settings.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/reports-agent-content-without-settings.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-agent-content-without-settings.requirement.spec.md#lint-reports-agent-content-in-a-project-folder-without-workspace-settings>)
