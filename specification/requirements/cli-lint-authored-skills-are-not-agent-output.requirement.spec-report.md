---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/authored-skills-are-not-agent-output.requirement.spec.md#authored-skills-are-excluded-from-unowned-agent-output-findings"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Authored skills are excluded from unowned agent output findings

## Statement

When a skill package has a valid manifest matching its path identity at its authored package path, lint shall exclude that package from unowned agent output findings whether or not it is declared and regardless of activation or configured agents, while continuing to report unowned native content and invalid package lookalikes.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/authored-skills-are-not-agent-output`.

## Evidence

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Platform checks using example, decision-table (per-change).

A real workspace holds the source package and overlapping native agent directory; production lint observes its ownership and normal/strict outcomes without mutating it.

## Verification

- [Acceptance platform checks in authored-skills-are-not-agent-output.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/authored-skills-are-not-agent-output.test.ts>)
- [Additional process checks in lint.e2e.test.ts](<../../apps/cli-e2e/src/lint.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/authored-skills-are-not-agent-output.requirement.spec.md#authored-skills-are-excluded-from-unowned-agent-output-findings>)
