---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/adopt/selected-batch-is-atomic.requirement.spec.md#the-explicitly-selected-mcp-adoption-batch-commits-atomically"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The explicitly selected MCP adoption batch commits atomically

## Statement

AXM shall treat all discovered unmanaged MCP candidates as one adoption batch unless names explicitly select a subset; any selected blocker or stale native source shall prevent the batch from changing desired state or native files, while a valid explicit subset may commit without altering excluded declarations.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/adopt/selected-batch-is-atomic`.

- [`cli/mutations-are-closure-atomic`](<cli-mutations-are-closure-atomic.requirement.spec-report.md>)
- Supersedes `cli/mcps/import/selected-batch-is-atomic`.

## Evidence

Platform checks using example (per-change).

Temporary workspace and native files observe the transaction and stale-source boundary.

## Verification

- [Platform checks in selected-batch-is-atomic.test.ts](<../../packages/core/workspace-features/src/configuration/mcp-adoption/selected-batch-is-atomic.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/adopt/selected-batch-is-atomic.requirement.spec.md#the-explicitly-selected-mcp-adoption-batch-commits-atomically>)
