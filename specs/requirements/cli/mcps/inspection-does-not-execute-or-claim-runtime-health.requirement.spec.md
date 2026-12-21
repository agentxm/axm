---
type: requirement-spec
id: cli_mcps_inspection-does-not-execute-or-claim-runtime-health
verification:
  - name: "Platform checks in inspection-does-not-execute-or-claim-runtime-health.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/show/inspection-does-not-execute-or-claim-runtime-health.test.ts
---

# MCP inspection is passive and distinguishes runtime evidence

## Statement

AXM MCP inspection shall report configuration, managed output and readiness separately from runtime, leave runtime not checked, and describe host actions without launching a process, contacting the server, resolving credential values or mutating configuration.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/inspection-does-not-execute-or-claim-runtime-health`.

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
