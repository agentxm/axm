---
type: requirement-spec
id: cli_instructions_adopt_preview-is-pure
verification:
  - name: "Platform checks in adopt-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/instructions/adopt-preview-is-pure.test.ts
---

# Instruction region adoption preview leaves both scopes unchanged

## Statement

When instruction region adoption runs in preview mode, AXM shall report the projection record it would make with a previewed outcome, without modifying instruction files, the lockfile, canonical sources, settings, or any other state in the selected or unselected scope. A refused preview shall also leave both scopes unchanged.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/instructions/adopt/preview-is-pure`.

- [`cli/instructions/adopt/records-current-projection`](records-current-projection.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Byte-identical snapshots of both scopes establish that native files and accepted sources remain unchanged.
