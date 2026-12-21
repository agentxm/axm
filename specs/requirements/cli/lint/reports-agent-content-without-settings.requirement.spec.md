---
type: requirement-spec
id: cli_lint_reports-agent-content-without-settings
verification:
  - name: "Platform checks in reports-agent-content-without-settings.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/reports-agent-content-without-settings.test.ts
---

# Lint reports agent content in a project folder without workspace settings

## Statement

When a project folder that is not the user home has no project workspace settings, lint shall report one warning per agent instruction file and per non-empty agent output directory under workspace/agent-content-has-settings naming its path, its entry count, and the agents that read it, as facts without commands; a folder with settings, or the user home itself, shall produce no such finding.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-agent-content-without-settings`.

## Evidence

Platform checks using example, decision-table (per-change).

Agent content and missing settings are real files in a project folder on disk, decided against a separate user home; production lint observes them without creating settings.
