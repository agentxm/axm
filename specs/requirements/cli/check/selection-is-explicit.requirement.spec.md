---
type: requirement-spec
id: cli_check_selection-is-explicit
verification:
  - name: "Acceptance memory checks in selection-is-explicit.test.ts"
    source: ../../../../apps/cli/src/root/check/selection-is-explicit.test.ts
  - name: "Additional process checks in typed-workspace-paths.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts
  - name: "Additional process checks in workspace-hook-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts
  - name: "Additional process checks in workspace-mcp-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts
---

# Local check requires one explicit local selection

## Statement

Root and all typed check routes shall accept exact local identities, repeated paths, or all selection, reject mixed or nonlocal selectors before workspace construction, and show contextual usage without domain work when no selection is supplied.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/selection-is-explicit`.

## Evidence

Memory checks using example, decision-table (per-change).

Typed inspection subprocesses resolve the actual authored manifest and an absent sibling in the selected workspace; ordinary check output records the selected assessment, strict policy, and path evidence.

The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.

Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
