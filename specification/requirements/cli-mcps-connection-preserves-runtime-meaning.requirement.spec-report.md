---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/connection-preserves-runtime-meaning.requirement.spec.md#mcp-connections-preserve-explicit-invocation-meaning"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP connections preserve explicit invocation meaning

## Statement

AXM shall preserve the explicitly declared transport, executable, ordered arguments, directory base and literal or symbolic values of an MCP connection, without shell splitting, environment resolution or URL-based transport inference, while reserving protocol metadata including Mcp-Param-* for the host.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/connection-preserves-runtime-meaning`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in connection-preserves-runtime-meaning.test.ts](<../../packages/core/workspace-kernel/src/agent-adapters/mcps/connection-preserves-runtime-meaning.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/connection-preserves-runtime-meaning.requirement.spec.md#mcp-connections-preserve-explicit-invocation-meaning>)
