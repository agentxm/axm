---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/reports-aggregate-projection-drift-at-unit-precision.requirement.spec.md#sync-identifies-the-shared-output-that-needs-updating"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync identifies the shared output that needs updating

## Statement

When an aggregate projection like an instruction file's rules or knowledge region drifts, a sync preview for the whole workspace, for one contributing extension, or for the contributors' type shall report it as stale or missing at the owning managed unit and region, and shall not attribute the cause to any individual contributing extension; applying that selection shall regenerate the whole region from every contributor, and when another contributor lacks accepted state the region shall stay blocked and unchanged. Drift shall be judged from the recorded generation of the region's inputs, so a hand edit inside a region alone shall not be reported as drift; when a rewrite is planned, the preview shall state for the region whether the bytes it replaces match what AXM last wrote or were modified since, without writing the lockfile.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/reports-aggregate-projection-drift-at-unit-precision`.

## Evidence

Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.

Platform checks using decision-table, contract, example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Acceptance platform checks in reports-aggregate-projection-drift-at-unit-precision.test.ts](<../../packages/core/workspace-features/src/sync/reports-aggregate-projection-drift-at-unit-precision.test.ts>)
- [Additional process checks in packs.e2e.test.ts](<../../apps/cli-e2e/src/packs.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/reports-aggregate-projection-drift-at-unit-precision.requirement.spec.md#sync-identifies-the-shared-output-that-needs-updating>)
