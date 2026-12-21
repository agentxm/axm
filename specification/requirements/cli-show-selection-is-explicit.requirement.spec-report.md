---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/show/selection-is-explicit.requirement.spec.md#local-inspection-requires-one-exact-selection-mode"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local inspection requires one exact selection mode

## Statement

Root and typed show commands shall accept ordered exact identities, repeated paths, or all selection, reject mixed modes and release or glob selectors before workspace construction, and display contextual usage when no selection is supplied.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/show/selection-is-explicit`.

## Evidence

Memory checks using example, decision-table (per-change).

The assembled CLI parses root and typed selectors in the chosen directory, returns equal full documents, and reports completed-query process exits for a conflict and a partial batch containing an exact miss.

## Verification

- [Acceptance memory checks in selection-is-explicit.test.ts](<../../apps/cli/src/root/show/selection-is-explicit.test.ts>)
- [Additional process checks in local-inspection.e2e.test.ts](<../../apps/cli-e2e/src/local-inspection.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/show/selection-is-explicit.requirement.spec.md#local-inspection-requires-one-exact-selection-mode>)
