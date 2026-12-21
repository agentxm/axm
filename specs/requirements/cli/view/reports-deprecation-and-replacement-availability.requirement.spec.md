---
type: requirement-spec
id: cli_view_reports-deprecation-and-replacement-availability
verification:
  - name: "Memory checks in reports-deprecation-and-replacement-availability.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/view/reports-deprecation-and-replacement-availability.test.ts
---

# View reports deprecation and replacement availability

## Statement

When viewing a deprecated extension, AXM shall report its reason and guidance while identifying an unavailable replacement without inventing a replacement identity.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reports-deprecation-and-replacement-availability`.

- `apps/cli/src/root/view/handler.test.ts`

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](../../../../packages/core/workspace-features/src/inspection/view/view-extension.ts)

## Evidence

Memory checks using example (per-change).
