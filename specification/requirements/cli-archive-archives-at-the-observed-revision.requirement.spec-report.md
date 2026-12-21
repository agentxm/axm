---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/archive/archives-at-the-observed-revision.requirement.spec.md#archival-uses-the-observed-revision"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Archival uses the observed revision

## Statement

The archive command shall read the selected extension's archival revision, condition its write on that exact revision, normalize a supplied public message, preserve it on omission, clear it only on explicit clearing, reject setting and clearing together as a usage error before Registry access, and report the Registry's acknowledged transition.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/archive/archives-at-the-observed-revision`.

- [`apps/cli/src/root/lifecycle/command.ts`](<../../apps/cli/src/root/lifecycle/command.ts>)

- [`packages/core/workspace-features/src/publishing/lifecycle/archival.ts`](<../../packages/core/workspace-features/src/publishing/lifecycle/archival.ts>)

## Evidence

Memory checks using example, contract (per-change).

The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.

## Verification

- [Acceptance memory checks in archives-at-the-observed-revision.test.ts](<../../packages/core/workspace-features/src/publishing/archival/archives-at-the-observed-revision.test.ts>)
- [Additional process checks in workspace-registry-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/archive/archives-at-the-observed-revision.requirement.spec.md#archival-uses-the-observed-revision>)
