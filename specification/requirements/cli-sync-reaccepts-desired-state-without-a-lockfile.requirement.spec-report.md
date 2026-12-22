---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/reaccepts-desired-state-without-a-lockfile.requirement.spec.md#sync-re-accepts-the-desired-state-of-a-workspace-without-a-lockfile"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync re-accepts the desired state of a workspace without a lockfile

## Statement

When a workspace's lockfile is absent, previewing and then applying sync, after any unproven acquired content is preserved outside its authoritative path, shall re-accept the desired state except for embedded selections into a lockfile at the supported version, selecting each re-accepted extension within its effective desired constraint so that a direct pin on a Pack member holds; when no version satisfies a Pack member's direct pin and every requiring Pack range, the preview and the apply shall each block that member and every Pack requiring it, naming every contributor, and the apply shall accept no resolution for them while independent extensions still converge; and a workspace holding only workspace-authored content shall finish without a lockfile.

For an embedded selection, sync shall require an accepted release and tree. A missing lock shall block that selection with recovery guidance even when the installed dependency appears to match the desired source.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/reaccepts-desired-state-without-a-lockfile`.

- [`workspace/desired-state/effective-constraint-has-one-owner`](<workspace-desired-state-effective-constraint-has-one-owner.requirement.spec-report.md>)
- Supersedes `cli/lockfile-rejections-name-recovery-routes`.

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in reaccepts-desired-state-without-a-lockfile.test.ts](<../../packages/core/workspace-features/src/sync/reaccepts-desired-state-without-a-lockfile.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/reaccepts-desired-state-without-a-lockfile.requirement.spec.md#sync-re-accepts-the-desired-state-of-a-workspace-without-a-lockfile>)
