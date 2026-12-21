---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/instructions/adopt/preview-is-pure.requirement.spec.md#instruction-region-adoption-preview-leaves-both-scopes-unchanged"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Instruction region adoption preview leaves both scopes unchanged

## Statement

When instruction region adoption runs in preview mode, AXM shall report the projection record it would make with a previewed outcome, without modifying instruction files, the lockfile, canonical sources, settings, or any other state in the selected or unselected scope. A refused preview shall also leave both scopes unchanged.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/instructions/adopt/preview-is-pure`.

- [`cli/instructions/adopt/records-current-projection`](<cli-instructions-adopt-records-current-projection.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Byte-identical snapshots of both scopes establish that native files and accepted sources remain unchanged.

## Verification

- [Platform checks in adopt-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/configuration/instructions/adopt-preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/instructions/adopt/preview-is-pure.requirement.spec.md#instruction-region-adoption-preview-leaves-both-scopes-unchanged>)
