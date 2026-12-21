---
type: requirement-spec
id: cli_packs_add_selects-members-without-ambiguity
verification:
  - name: "Platform checks in add-to-pack-selects-members-without-ambiguity.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-selects-members-without-ambiguity.test.ts
---

# Pack add selects the requested members without confusing shared names

## Statement

When adding dependencies to an authored pack, AXM shall resolve the configured pack by its local name or unique full identity, add only members selected by full identity or an unambiguous name or name pattern, and refuse ambiguous or unmatched selections without editing the pack.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/add/selects-members-without-ambiguity`.

- [`packages/core/workspace-features/src/authoring/pack-membership/configured-pack-selector.ts`](../../../../../packages/core/workspace-features/src/authoring/pack-membership/configured-pack-selector.ts)

- [`packages/core/workspace-features/src/authoring/pack-membership/change-pack-membership.ts`](../../../../../packages/core/workspace-features/src/authoring/pack-membership/change-pack-membership.ts)

## Evidence

Platform checks using example, decision-table (per-change).

Selection is decided by the membership use case over the workspace's own desired state; a real project directory shows both which dependencies the manifest gained and that a refused selection left every byte alone.
