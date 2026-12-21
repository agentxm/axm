---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/declared-official-skill-must-be-compatible.requirement.spec.md#lint-holds-a-declared-official-axm-skill-to-compatibility"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint holds a declared official AXM skill to compatibility

## Statement

When the workspace declares the official AXM skill, lint shall judge only the package its desired and accepted state select, report a compatibility error and fail when that package is missing, incompatible, skewed, authored, or unreadable, and report clean and succeed when that package and the CLI satisfy its declared bounded compatibility range, including prerelease versions within that range; another copy of the skill elsewhere on disk shall neither rescue nor fail the selected package.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/declared-official-skill-must-be-compatible`.

- [`apps/cli/help/topics/upgrade.md`](<../../apps/cli/help/topics/upgrade.md>)

- [`apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts`](<../../apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts>)
- Supersedes `cli/lint/official-skill-findings-follow-declared-intent`.

## Evidence

Only a real CLI invocation composes the startup update check alongside the lint path, so only a process can show that disabling the check leaves the local compatibility finding in place.

Platform checks using decision-table (per-change).

Each state is a declaration plus a canonical package on a real workspace directory, evaluated against a pinned CLI release; the built executable adjudicates nothing this rule decides.

## Verification

- [Acceptance platform checks in declared-official-skill-must-be-compatible.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/declared-official-skill-must-be-compatible.test.ts>)
- [Additional process checks in startup-check-does-not-hide-findings.e2e.test.ts](<../../apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/declared-official-skill-must-be-compatible.requirement.spec.md#lint-holds-a-declared-official-axm-skill-to-compatibility>)
