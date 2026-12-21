---
type: requirement-spec
id: cli_hooks_test_executes-declared-fixtures
verification:
  - name: "Acceptance platform checks in executes-declared-fixtures.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/hooks/executes-declared-fixtures.test.ts
  - name: "Additional process checks in workspace-hook-observations.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts
---

# Explicit fixture execution produces bounded, attributable evidence

## Statement

When a person explicitly tests a Hook extension, AXM shall execute only selected declared fixtures with bounded input, output, and duration; compare declared exit codes and output; omit raw process output from receipts; and record fixture evidence separately from native host invocation. Unknown fixture selection and invalid native JSON shall be refused before executing that fixture.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../../axm.system.spec.md#extension-adoption)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/test/executes-declared-fixtures`.

## Evidence

Platform checks using example, decision-table (per-change).

Real child processes demonstrate exit status, output, deadlines, and persisted receipts.

The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.
