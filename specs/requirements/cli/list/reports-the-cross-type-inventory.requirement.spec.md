---
type: requirement-spec
id: cli_list_reports-the-cross-type-inventory
verification:
  - name: "Platform checks in reports-the-cross-type-inventory.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/extension-list/reports-the-cross-type-inventory.test.ts
---

# List reports the current inventory across extension types

## Statement

When listing extensions, AXM shall report the current local inventory matching any requested agent filter across all extension types or the union of explicitly selected types without duplicates, including configured extensions that are disabled or missing. List items shall report management as direct for a direct declaration or pack for a member supplied only by packs, identify each distinct active pack that supplies the extension in either case, and count each item once under its management category. Pack items shall report the active member count across the full workspace independently of list filters, zero for dormant packs and null for unavailable membership.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/reports-the-cross-type-inventory`.

- `apps/cli/src/root/list/command.test.ts`

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](../../../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts)

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
