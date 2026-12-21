---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/source-distribution-selection-is-stable.requirement.spec.md#mcp-source-distribution-choice-is-explicit-and-stable"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP source distribution choice is explicit and stable

## Statement

AXM shall select one distribution per local MCP connection independently of agent order, persist a selector based on stable distribution properties, and refuse unresolved, disappearing or ambiguous selections before projection.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/source-distribution-selection-is-stable`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in source-distribution-selection-is-stable.test.ts](<../../packages/core/workspace-kernel/src/agent-adapters/mcps/source-distribution-selection-is-stable.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/source-distribution-selection-is-stable.requirement.spec.md#mcp-source-distribution-choice-is-explicit-and-stable>)
