---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/test/executes-declared-fixtures.requirement.spec.md#explicit-fixture-execution-produces-bounded-attributable-evidence"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Explicit fixture execution produces bounded, attributable evidence

## Statement

When a person explicitly tests a Hook extension, AXM shall execute only selected declared fixtures with bounded input, output, and duration; compare declared exit codes and output; omit raw process output from receipts; and record fixture evidence separately from native host invocation. Unknown fixture selection and invalid native JSON shall be refused before executing that fixture.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/test/executes-declared-fixtures`.

## Evidence

Platform checks using example, decision-table (per-change).

Real child processes demonstrate exit status, output, deadlines, and persisted receipts.

The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.

## Verification

- [Acceptance platform checks in executes-declared-fixtures.test.ts](<../../packages/core/workspace-features/src/authoring/hooks/executes-declared-fixtures.test.ts>)
- [Additional process checks in workspace-hook-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/test/executes-declared-fixtures.requirement.spec.md#explicit-fixture-execution-produces-bounded-attributable-evidence>)
