---
type: requirement-spec
id: cli_mcps_native-precedence-is-visible
verification:
  - name: "Platform checks in native-precedence-is-visible.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/agent-adapters/mcps/native-precedence-is-visible.test.ts
---

# Competing native MCP declarations remain visible and untouched

## Statement

AXM shall refuse to project beneath an observed higher-priority native declaration or an ambiguous competing reader, identify the effective winner where known, and preserve the competing file.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/native-precedence-is-visible`.

## Evidence

Platform checks using example (per-change).

Real native files exercise the shared target planner without launching a host.
