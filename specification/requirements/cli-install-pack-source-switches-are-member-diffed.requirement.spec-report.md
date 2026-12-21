---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/pack-source-switches-are-member-diffed.requirement.spec.md#pack-authority-switches-are-atomic-member-diffed-reinstalls"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack authority switches are atomic member-diffed reinstalls

## Statement

When install resolves an accepted Pack identity from another source authority, it shall preview every member as added, removed, retained, source-changed, version-changed, or unchanged with prior and target authority evidence; apply the target manifest as one atomic graph transition; retain a dropped member that is also desired directly; and leave the prior graph unchanged when any target member cannot resolve.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/pack-source-switches-are-member-diffed`.

- [`cli/install/source-switches-are-previewed-and-atomic`](<cli-install-source-switches-are-previewed-and-atomic.requirement.spec-report.md>)

## Evidence

Platform checks using example, state-transition, invariant (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in pack-source-switches-are-member-diffed.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/pack-source-switches-are-member-diffed.test.ts>)

---

[View source](<../../specs/requirements/cli/install/pack-source-switches-are-member-diffed.requirement.spec.md#pack-authority-switches-are-atomic-member-diffed-reinstalls>)
