---
type: requirement-spec
id: cli_list_reports-deprecation-guidance
verification:
  - name: "Platform checks in reports-deprecation-guidance.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/extension-list/reports-deprecation-guidance.test.ts
---

# Deprecation listings report available replacement guidance

## Statement

When listing deprecated installations, AXM shall return the Registry’s deprecation reason, notes, and replacement availability for each matching installation.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/reports-deprecation-guidance`.

- `apps/cli/src/root/list/command.test.ts`

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](../../../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
