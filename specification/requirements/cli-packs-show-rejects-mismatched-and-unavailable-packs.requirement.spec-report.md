---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/packs/show/rejects-mismatched-and-unavailable-packs.requirement.spec.md#pack-inspection-refuses-identity-mismatches-and-preserves-incomplete-local-facts"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack inspection refuses identity mismatches and preserves incomplete local facts

## Statement

Local Pack inspection shall refuse unmatched or conflicting identities without describing a different Pack, while retaining justified local facts with incomplete coverage when the matching Pack manifest is unavailable or malformed.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/show/rejects-mismatched-and-unavailable-packs`.

- [`packages/core/workspace-features/src/inspection/packs/pack-members.ts`](<../../packages/core/workspace-features/src/inspection/packs/pack-members.ts>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in show-rejects-mismatched-and-unavailable-packs.test.ts](<../../packages/core/workspace-features/src/inspection/packs/show-rejects-mismatched-and-unavailable-packs.test.ts>)

---

[View source](<../../specs/requirements/cli/packs/show/rejects-mismatched-and-unavailable-packs.requirement.spec.md#pack-inspection-refuses-identity-mismatches-and-preserves-incomplete-local-facts>)
