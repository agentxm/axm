---
type: requirement-spec
id: cli_view_reads-the-selected-registry
verification:
  - name: "Platform checks in reads-the-selected-registry.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/view/reads-the-selected-registry.test.ts
---

# View retrieves metadata from the selected Registry

## Statement

When viewing an extension, AXM shall retrieve its metadata from the explicitly named Registry or the configured default Registry when no name is supplied.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reads-the-selected-registry`.

- `apps/cli/src/root/view/handler.test.ts`

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](../../../../packages/core/workspace-features/src/inspection/view/view-extension.ts)

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
