---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/inspection-does-not-execute-or-claim-runtime-health.requirement.spec.md#mcp-inspection-is-passive-and-distinguishes-runtime-evidence"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP inspection is passive and distinguishes runtime evidence

## Statement

AXM MCP inspection shall report configuration, managed output and readiness separately from runtime, leave runtime not checked, and describe host actions without launching a process, contacting the server, resolving credential values or mutating configuration.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/inspection-does-not-execute-or-claim-runtime-health`.

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.

## Verification

- [Platform checks in inspection-does-not-execute-or-claim-runtime-health.test.ts](<../../packages/core/workspace-features/src/inspection/show/inspection-does-not-execute-or-claim-runtime-health.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/inspection-does-not-execute-or-claim-runtime-health.requirement.spec.md#mcp-inspection-is-passive-and-distinguishes-runtime-evidence>)
