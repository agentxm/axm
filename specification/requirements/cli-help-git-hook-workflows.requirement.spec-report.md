---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/git-hook-workflows.requirement.spec.md#git-hook-guidance-connects-branch-changes-and-staged-commits-to-the-appropriate-axm-check"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Git hook guidance connects branch changes and staged commits to the appropriate AXM check

## Statement

Project users shall be able to discover and use bundled Git hook recipes to check the staged commit and check or reconcile the current checkout after branch changes, preserving local edits and surfacing planning failures separately from actionable drift.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

Git and a POSIX shell are available to the consumer.

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/git-hook-workflows`.

## Evidence

Process checks using example (per-change).

Git runs hooks extracted from the compiled CLI help in a disposable two-branch project. The index, workspace lock, visible instructions, diagnostics, and exit status expose the effects.

## Verification

- [Process checks in git-hook-guidance.e2e.test.ts](<../../apps/cli-e2e/src/git-hook-guidance.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/help/git-hook-workflows.requirement.spec.md#git-hook-guidance-connects-branch-changes-and-staged-commits-to-the-appropriate-axm-check>)
