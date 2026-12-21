---
type: requirement-spec
id: cli_lint_declared-official-skill-must-be-compatible
verification:
  - name: "Acceptance platform checks in declared-official-skill-must-be-compatible.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/declared-official-skill-must-be-compatible.test.ts
  - name: "Additional process checks in startup-check-does-not-hide-findings.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts
---

# Lint holds a declared official AXM skill to compatibility

## Statement

When the workspace declares the official AXM skill, lint shall judge only the package its desired and accepted state select, report a compatibility error and fail when that package is missing, incompatible, skewed, authored, or unreadable, and report clean and succeed when that package and the CLI satisfy its declared bounded compatibility range, including prerelease versions within that range; another copy of the skill elsewhere on disk shall neither rescue nor fail the selected package.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/declared-official-skill-must-be-compatible`.

- [`apps/cli/help/topics/upgrade.md`](../../../../apps/cli/help/topics/upgrade.md)

- [`apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts`](../../../../apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts)
- Supersedes `cli/lint/official-skill-findings-follow-declared-intent`.

## Evidence

Only a real CLI invocation composes the startup update check alongside the lint path, so only a process can show that disabling the check leaves the local compatibility finding in place.

Platform checks using decision-table (per-change).

Each state is a declaration plus a canonical package on a real workspace directory, evaluated against a pinned CLI release; the built executable adjudicates nothing this rule decides.
