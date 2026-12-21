---
type: requirement-spec
id: cli_lint_reports-facts-without-mutation
verification:
  - name: "Acceptance platform checks in reports-facts-without-mutation.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/reports-facts-without-mutation.test.ts
  - name: "Additional process checks in lint.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/lint.e2e.test.ts
---

# Lint preserves workspace files whether the run succeeds or fails

## Statement

When lint runs without --fix, it shall preserve every workspace file, directory, symbolic link, and file's contents whether the run succeeds or fails.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-facts-without-mutation`.

## Evidence

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Platform checks using example (per-change).

The workspace is a real directory of files, directories and symbolic links, so the whole-tree snapshot before and after is the decisive evidence; nothing about the guarantee needs a separate process.
