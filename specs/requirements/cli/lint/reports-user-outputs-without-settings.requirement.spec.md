---
type: requirement-spec
id: cli_lint_reports-user-outputs-without-settings
verification:
  - name: "Platform checks in reports-user-outputs-without-settings.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/reports-user-outputs-without-settings.test.ts
---

# Lint reports AXM-owned user-scope agent outputs when user settings are unreadable

## Statement

When user-scope agent outputs carry AXM ownership proof and the user workspace has no readable settings, a project lint run shall report one warning per such output under workspace/user-outputs-have-settings naming its type, path, ownership proof, and the expected user settings path, as facts without commands, and shall not report user-scope outputs without ownership proof. A user-scope Subagent file is owned when its name is an accepted user-scope Subagent at the agent's native path; a hand-written Subagent file beside it is not.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-user-outputs-without-settings`.

## Evidence

Platform checks using example (per-change).

Ownership proof is a real symlink to the exact canonical source named by an accepted user-scope resolution and settings readability is a real file under a separate user home; production lint observes both without mutating either.
