---
type: requirement-spec
id: cli_packs_remove_removes-only-selected-dependencies
verification:
  - name: "Platform checks in remove-from-pack-removes-only-selected-dependencies.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/pack-membership/remove-from-pack-removes-only-selected-dependencies.test.ts
---

# Pack remove changes only the selected dependency declarations

## Statement

When a person removes matching dependencies from a workspace-authored pack, AXM shall remove only those manifest entries while preserving installed member content and direct workspace declarations, and shall refuse an unmatched selector or an externally sourced pack without changing the manifest.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/remove/removes-only-selected-dependencies`.

- [`packages/core/workspace-features/src/authoring/pack-membership/edit-pack-dependencies.test.ts`](../../../../../packages/core/workspace-features/src/authoring/pack-membership/edit-pack-dependencies.test.ts)

- [`packages/core/workspace-features/src/authoring/pack-membership/change-pack-membership.ts`](../../../../../packages/core/workspace-features/src/authoring/pack-membership/change-pack-membership.ts)

## Evidence

Platform checks using example, decision-table (per-change).

The manifest edit and everything it must leave alone — acquired member content, settings, the lockfile — are all observable in a real project directory the membership use case writes through.
