---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/findings-name-the-violated-invariant.requirement.spec.md#lint-findings-identify-the-violated-invariant-and-affected-subject-as-facts"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint findings identify the violated invariant and affected subject as facts

## Statement

When lint reports a finding in machine output mode, the finding shall carry a stable rule identity, the affected subject, the deciding authority, the observed state, the expected invariant, and its location.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/findings-name-the-violated-invariant`.

## Evidence

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Platform checks using contract (per-change).

The finding's fact fields are fields of the feature's own machine document; the envelope that carries it to a consumer is the CLI's concern, not this rule's.

## Verification

- [Acceptance platform checks in findings-name-the-violated-invariant.test.ts](<../../packages/core/workspace-features/src/linting/document/findings-name-the-violated-invariant.test.ts>)
- [Additional process checks in lint.e2e.test.ts](<../../apps/cli-e2e/src/lint.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/findings-name-the-violated-invariant.requirement.spec.md#lint-findings-identify-the-violated-invariant-and-affected-subject-as-facts>)
