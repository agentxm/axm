---
type: requirement-spec
id: cli_view_public-metadata-requires-no-management-access
verification:
  - name: "Memory checks in public-metadata-requires-no-management-access.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/view/public-metadata-requires-no-management-access.test.ts
---

# Public metadata can be viewed without management access

## Statement

When viewing public extension metadata through the default Registry, AXM shall complete the read without a workspace, credentials, or a protected visibility-management request.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/public-metadata-requires-no-management-access`.

- `apps/cli/src/root/view/handler.test.ts`

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](../../../../packages/core/workspace-features/src/inspection/view/view-extension.ts)

## Evidence

Memory checks using example (per-change).
