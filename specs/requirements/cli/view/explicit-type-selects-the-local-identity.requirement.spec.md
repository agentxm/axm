---
type: requirement-spec
id: cli_view_explicit-type-selects-the-local-identity
verification:
  - name: "Platform checks in explicit-type-selects-the-local-identity.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/view/explicit-type-selects-the-local-identity.test.ts
---

# An explicit type selects the local name's configured identity

## Statement

When metadata is requested for an installed extension by local name with an explicit type, AXM shall use the Registry identity the workspace configured for that name and type, and shall reject a local name without --type before probing any workspace identity or Registry. An explicit type takes preference over a same-named entry of another type and to any accepted resolution recorded for another owner.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/explicit-type-selects-the-local-identity`.

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](../../../../packages/core/workspace-features/src/inspection/view/view-extension.ts)

- [`packages/core/workspace-kernel/src/sources/resolve-identifier.ts`](../../../../packages/core/workspace-kernel/src/sources/resolve-identifier.ts)

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
