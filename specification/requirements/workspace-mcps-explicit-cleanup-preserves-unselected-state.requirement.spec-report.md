---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/mcps/explicit-cleanup-preserves-unselected-state.requirement.spec.md#explicit-mcp-cleanup-preserves-the-native-container-and-unselected-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Explicit MCP cleanup preserves the native container and unselected state

## Statement

Explicit MCP cleanup shall remove only the selected native key, preserve other values and the native file, and require no ownership receipt or historical insertion baseline. Removing intent alone shall not select a key for cleanup.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/mcps/explicit-cleanup-preserves-unselected-state`.

- Supersedes `workspace/mcps/withdraws-eligible-native-insertions-exactly`.

## Evidence

Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.

Platform checks using decision-table (per-change).

Real native files expose complete-entry removal, retained containers, and receipt creation.

## Verification

- [Acceptance platform checks in explicit-cleanup-preserves-unselected-state.test.ts](<../../packages/core/workspace-kernel/src/projection/mcps/explicit-cleanup-preserves-unselected-state.test.ts>)
- [Additional process checks in native-round-trip.e2e.test.ts](<../../apps/cli-e2e/src/native-round-trip.e2e.test.ts>)

---

[View source](<../../specs/requirements/workspace/mcps/explicit-cleanup-preserves-unselected-state.requirement.spec.md#explicit-mcp-cleanup-preserves-the-native-container-and-unselected-state>)
