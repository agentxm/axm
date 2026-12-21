---
type: requirement-spec
id: cli_show_selection-is-explicit
verification:
  - name: "Acceptance memory checks in selection-is-explicit.test.ts"
    source: ../../../../apps/cli/src/root/show/selection-is-explicit.test.ts
  - name: "Additional process checks in local-inspection.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/local-inspection.e2e.test.ts
---

# Local inspection requires one exact selection mode

## Statement

Root and typed show commands shall accept ordered exact identities, repeated paths, or all selection, reject mixed modes and release or glob selectors before workspace construction, and display contextual usage when no selection is supplied.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/show/selection-is-explicit`.

## Evidence

Memory checks using example, decision-table (per-change).

The assembled CLI parses root and typed selectors in the chosen directory, returns equal full documents, and reports completed-query process exits for a conflict and a partial batch containing an exact miss.
