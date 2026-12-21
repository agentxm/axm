---
type: requirement-spec
id: cli_view_reports-archival-and-effective-lifecycle-state
verification:
  - name: "Memory checks in reports-archival-and-effective-lifecycle-state.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/view/reports-archival-and-effective-lifecycle-state.test.ts
---

# View reports archival and the effective lifecycle state

## Statement

When viewing an archived extension, AXM shall report its archival timestamp and optional message, retain independent deprecation guidance, and identify archived as the effective lifecycle state in human and machine-readable data.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reports-archival-and-effective-lifecycle-state`.

- [`apps/cli/src/root/view/view.ts`](../../../../apps/cli/src/root/view/view.ts)

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](../../../../packages/core/workspace-features/src/inspection/view/view-extension.ts)

## Evidence

Memory checks using example (per-change).
