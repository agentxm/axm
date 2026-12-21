---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-facts-without-mutation.requirement.spec.md#lint-preserves-workspace-files-whether-the-run-succeeds-or-fails"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint preserves workspace files whether the run succeeds or fails

## Statement

When lint runs without --fix, it shall preserve every workspace file, directory, symbolic link, and file's contents whether the run succeeds or fails.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-facts-without-mutation`.

## Evidence

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Platform checks using example (per-change).

The workspace is a real directory of files, directories and symbolic links, so the whole-tree snapshot before and after is the decisive evidence; nothing about the guarantee needs a separate process.

## Verification

- [Acceptance platform checks in reports-facts-without-mutation.test.ts](<../../packages/core/workspace-features/src/linting/run/reports-facts-without-mutation.test.ts>)
- [Additional process checks in lint.e2e.test.ts](<../../apps/cli-e2e/src/lint.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-facts-without-mutation.requirement.spec.md#lint-preserves-workspace-files-whether-the-run-succeeds-or-fails>)
