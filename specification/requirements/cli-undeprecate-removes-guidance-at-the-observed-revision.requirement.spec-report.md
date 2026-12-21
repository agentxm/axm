---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/undeprecate/removes-guidance-at-the-observed-revision.requirement.spec.md#deprecation-removal-uses-the-observed-revision"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Deprecation removal uses the observed revision

## Statement

The undeprecate command shall read the selected extension's deprecation revision, use that exact revision as the removal precondition, and report the Registry's acknowledged transition without silently replacing a rejected precondition.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/undeprecate/removes-guidance-at-the-observed-revision`.

- [`apps/cli/src/root/lifecycle/command.ts`](<../../apps/cli/src/root/lifecycle/command.ts>)

- `apps/cli/src/root/lifecycle/command.test.ts`

## Evidence

Memory checks using example, contract (per-change).

## Verification

- [Memory checks in removes-guidance-at-the-observed-revision.test.ts](<../../packages/core/workspace-features/src/publishing/deprecation/removes-guidance-at-the-observed-revision.test.ts>)

---

[View source](<../../specs/requirements/cli/undeprecate/removes-guidance-at-the-observed-revision.requirement.spec.md#deprecation-removal-uses-the-observed-revision>)
