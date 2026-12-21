---
type: requirement-spec
id: cli_packs_show_rejects-mismatched-and-unavailable-packs
verification:
  - name: "Platform checks in show-rejects-mismatched-and-unavailable-packs.test.ts"
    source: ../../../../../packages/core/workspace-features/src/inspection/packs/show-rejects-mismatched-and-unavailable-packs.test.ts
---

# Pack inspection refuses identity mismatches and preserves incomplete local facts

## Statement

Local Pack inspection shall refuse unmatched or conflicting identities without describing a different Pack, while retaining justified local facts with incomplete coverage when the matching Pack manifest is unavailable or malformed.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/show/rejects-mismatched-and-unavailable-packs`.

- [`packages/core/workspace-features/src/inspection/packs/pack-members.ts`](../../../../../packages/core/workspace-features/src/inspection/packs/pack-members.ts)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
