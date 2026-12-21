---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/selected-distribution-inputs-follow-registry-semantics.requirement.spec.md#mcp-bindings-honor-the-selected-distributions-input-semantics"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP bindings honor the selected distribution's input semantics

## Statement

AXM shall bind only inputs of the selected distribution through unique scoped locators, preserve fixed values, defaults, optional omission and repeated argument order, and refuse unused, ambiguous or unsafe bindings before settlement.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/selected-distribution-inputs-follow-registry-semantics`.

## Evidence

Memory checks using decision-table, example (per-change).

Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.

## Verification

- [Acceptance memory checks in selected-distribution-inputs-follow-registry-semantics.test.ts](<../../packages/core/workspace-kernel/src/agent-adapters/mcps/selected-distribution-inputs-follow-registry-semantics.test.ts>)
- [Additional process checks in workspace-mcp-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/selected-distribution-inputs-follow-registry-semantics.requirement.spec.md#mcp-bindings-honor-the-selected-distributions-input-semantics>)
