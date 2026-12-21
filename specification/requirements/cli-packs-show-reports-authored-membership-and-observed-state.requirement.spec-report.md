---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/packs/show/reports-authored-membership-and-observed-state.requirement.spec.md#pack-inspection-reports-declared-members-and-observed-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack inspection reports declared members and observed state

## Statement

When inspecting a configured pack, AXM shall report the pack’s source authority, canonical manifest, and, for each declared member, its authored declaration (constraint and explicit Registry endpoint or inherited source), the local names it is held under, the source identity it is bound to, its resolution status (accepted, authored, or unresolved with a reason), and its desired reachability judged from the canonical observation of the member: satisfying when the member is desired and its accepted or authored version is inside this pack’s range, excluded when that version is outside it, and missing when no desired route reaches it; inspection shall never invent an accepted resolution or expose a resolution key.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/show/reports-authored-membership-and-observed-state`.

- [`packages/core/workspace-features/src/inspection/packs/pack-members.ts`](<../../packages/core/workspace-features/src/inspection/packs/pack-members.ts>)

- [`apps/cli-e2e/src/scope-consistency.e2e.test.ts`](<../../apps/cli-e2e/src/scope-consistency.e2e.test.ts>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in show-reports-authored-membership-and-observed-state.test.ts](<../../packages/core/workspace-features/src/inspection/packs/show-reports-authored-membership-and-observed-state.test.ts>)

---

[View source](<../../specs/requirements/cli/packs/show/reports-authored-membership-and-observed-state.requirement.spec.md#pack-inspection-reports-declared-members-and-observed-state>)
