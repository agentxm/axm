---
type: requirement-spec
id: cli_instructions_adopt_records-current-projection
verification:
  - name: "Platform checks in records-current-projection.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/instructions/records-current-projection.test.ts
---

# Instruction region adoption records the planned region as current

## Statement

When explicitly asked to adopt the Rules or Knowledge region of the instruction file the selected scope's settings plan, AXM shall record that region's current generation and the digest of its body as found in the lockfile, so later reconciliation treats it as current, without changing the instruction file, desired settings, canonical sources or accepted resolutions. An absent or malformed region, a region in any other file, a region without accepted source authority, and a region or authority that changed after planning shall be refused without mutation; ordinary sync shall not adopt.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Extension adoption](../../../../axm.system.spec.md#extension-adoption)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/adopt/records-current-projection`.

- [`workspace/projections/native-regions-follow-planned-target`](../../../workspace/projections/native-regions-follow-planned-target.requirement.spec.md)
- Supersedes `cli/instructions/adopt/records-exact-scoped-authority`.

## Evidence

Platform checks using example, decision-table (per-change).

Exact instruction bytes, the persisted lockfile, and stale file observations require a real temporary filesystem.
