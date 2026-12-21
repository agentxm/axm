---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/entries-declare-exactly-one-transport.requirement.spec.md#mcp-entries-declare-an-explicit-connection-or-a-sourced-distribution"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP entries declare an explicit connection or a sourced distribution

## Statement

An MCP settings entry shall declare either one explicit inline transport or one source with distribution preferences; a source-less preference shall configure only a Pack-supplied member, and ambiguous, legacy or unknown fields shall be refused without rewriting the user's file.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/entries-declare-exactly-one-transport`.

- [`cli/invalid-workspace-state-gates-operations`](<cli-invalid-workspace-state-gates-operations.requirement.spec-report.md>)
- Supersedes `cli/mcps/inline-authority-is-operation-coherent`.

## Evidence

Memory checks using decision-table (per-change).

Settings decoding decides whether authored invocation intent is accepted.

## Verification

- [Memory checks in mcp-entries-declare-exactly-one-transport.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/settings/mcp-entries-declare-exactly-one-transport.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/entries-declare-exactly-one-transport.requirement.spec.md#mcp-entries-declare-an-explicit-connection-or-a-sourced-distribution>)
