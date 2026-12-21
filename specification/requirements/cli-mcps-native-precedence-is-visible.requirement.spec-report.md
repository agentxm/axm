---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/native-precedence-is-visible.requirement.spec.md#competing-native-mcp-declarations-remain-visible-and-untouched"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Competing native MCP declarations remain visible and untouched

## Statement

AXM shall refuse to project beneath an observed higher-priority native declaration or an ambiguous competing reader, identify the effective winner where known, and preserve the competing file.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/native-precedence-is-visible`.

## Evidence

Platform checks using example (per-change).

Real native files exercise the shared target planner without launching a host.

## Verification

- [Platform checks in native-precedence-is-visible.test.ts](<../../packages/core/workspace-kernel/src/agent-adapters/mcps/native-precedence-is-visible.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/native-precedence-is-visible.requirement.spec.md#competing-native-mcp-declarations-remain-visible-and-untouched>)
