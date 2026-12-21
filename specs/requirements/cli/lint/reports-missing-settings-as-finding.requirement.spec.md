---
type: requirement-spec
id: cli_lint_reports-missing-settings-as-finding
verification:
  - name: "Platform checks in reports-missing-settings-as-finding.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/reports-missing-settings-as-finding.test.ts
---

# Lint reports a folder without workspace settings instead of refusing to run

## Statement

When the selected scope has no workspace settings, lint shall complete and report the missing settings file as an error under workspace/initialized alongside its other findings, and shall not create the settings file.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-missing-settings-as-finding`.

- [`apps/cli-e2e/src/cli-commands/lint/command.e2e.ts`](../../../../apps/cli-e2e/src/cli-commands/lint/command.e2e.ts)

## Evidence

Platform checks using example (per-change).

A missing settings file is a real absence in a folder on disk; the lint feature over live workspace services decides whether the run completes and what it reports.
