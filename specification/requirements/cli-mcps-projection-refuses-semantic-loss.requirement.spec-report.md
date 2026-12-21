---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/projection-refuses-semantic-loss.requirement.spec.md#native-mcp-projection-refuses-semantic-loss"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native MCP projection refuses semantic loss

## Statement

AXM shall render one explicitly selected MCP invocation using the target host's supported per-field semantics, preserve literal tokens and native credential references, and refuse unrepresentable transports, interpolation and execution syntax without shims.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/projection-refuses-semantic-loss`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in projection-refuses-semantic-loss.test.ts](<../../packages/core/workspace-kernel/src/agent-adapters/mcps/projection-refuses-semantic-loss.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/projection-refuses-semantic-loss.requirement.spec.md#native-mcp-projection-refuses-semantic-loss>)
