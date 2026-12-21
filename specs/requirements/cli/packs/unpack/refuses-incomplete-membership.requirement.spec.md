---
type: requirement-spec
id: cli_packs_unpack_refuses-incomplete-membership
verification:
  - name: "Platform checks in unpack-refuses-incomplete-membership.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/unpack/unpack-refuses-incomplete-membership.test.ts
---

# Unpack refuses missing packs and members without usable resolutions

## Statement

When a requested pack is absent or its membership and accepted member identities cannot be established, AXM shall refuse unpacking without changing workspace declarations, installed content, or accepted resolutions.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/unpack/refuses-incomplete-membership`.

## Evidence

Platform checks using example, decision-table (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
