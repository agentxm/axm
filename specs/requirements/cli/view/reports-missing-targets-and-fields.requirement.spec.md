---
type: requirement-spec
id: cli_view_reports-missing-targets-and-fields
verification:
  - name: "Platform checks in reports-missing-targets-and-fields.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/view/reports-missing-targets-and-fields.test.ts
---

# View reports missing metadata without a success result

## Statement

When an extension or requested metadata field is unavailable, AXM shall report the missing target or field without emitting a successful metadata result.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reports-missing-targets-and-fields`.

- `apps/cli/src/root/view/handler.test.ts`

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](../../../../packages/core/workspace-features/src/inspection/view/view-extension.ts)

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
