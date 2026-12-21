---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/migrate/preview-is-pure.requirement.spec.md#migration-preview-preserves-the-workspace"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Migration preview preserves the workspace

## Statement

Previewing an obsolete or superseded installed extension shall report the migration plan without changing desired settings, accepted resolution, retained packages, or agent projections.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/migrate/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/lifecycle/migrate/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/migrate/preview-is-pure.requirement.spec.md#migration-preview-preserves-the-workspace>)
