---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/unarchive/restores-at-the-observed-revision.requirement.spec.md#unarchive-uses-the-observed-revision"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unarchive uses the observed revision

## Statement

The unarchive command shall read the selected extension's archival revision, use that exact revision as the removal precondition, and report either the acknowledged restoration or the Registry's rejected precondition without replaying the write.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/unarchive/restores-at-the-observed-revision`.

- [`apps/cli/src/root/lifecycle/command.ts`](<../../apps/cli/src/root/lifecycle/command.ts>)

- [`packages/core/workspace-features/src/publishing/lifecycle/archival.ts`](<../../packages/core/workspace-features/src/publishing/lifecycle/archival.ts>)

## Evidence

Memory checks using example, contract (per-change).

## Verification

- [Memory checks in unarchives-at-the-observed-revision.test.ts](<../../packages/core/workspace-features/src/publishing/archival/unarchives-at-the-observed-revision.test.ts>)

---

[View source](<../../specs/requirements/cli/unarchive/restores-at-the-observed-revision.requirement.spec.md#unarchive-uses-the-observed-revision>)
