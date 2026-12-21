---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-project-outputs-shadowed-by-user-scope.requirement.spec.md#lint-reports-project-agent-outputs-that-share-a-name-with-a-user-scope-output"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint reports project agent outputs that share a name with a user-scope output

## Statement

When a resolvable project agent skill or subagent output shares its name with a resolvable user-scope output that a configured agent reads, lint shall report one warning per pair of physical content trees, retaining every reader/path pair under workspace/project-outputs-not-shadowed naming the type, the name, both paths, and only configured agents that read both, as facts without commands.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Agents resolve user-scope skill and subagent directories relative to the selected user home.

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-project-outputs-shadowed-by-user-scope`.

## Evidence

Platform checks using example (per-change).

A collision is decided from real agent directories under a project folder and a separate user home on disk; production lint observes both without mutating either.

## Open questions

Which copy an agent loads when names collide is agent-defined and not recorded in the agent capability catalog, so the finding names no winner.

## Verification

- [Platform checks in reports-project-outputs-shadowed-by-user-scope.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/reports-project-outputs-shadowed-by-user-scope.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-project-outputs-shadowed-by-user-scope.requirement.spec.md#lint-reports-project-agent-outputs-that-share-a-name-with-a-user-scope-output>)
