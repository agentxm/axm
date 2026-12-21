---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/credentials-remain-host-owned.requirement.spec.md#mcp-credentials-remain-owned-by-the-native-host"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP credentials remain owned by the native host

## Statement

AXM shall accept MCP credentials only as symbolic native environment references or native OAuth intent, refuse known credentials in literal configuration, URLs and process arguments, and project credential references without obtaining or storing their values. MCP lifecycle operations shall neither depend on nor erase OS credential entries.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/credentials-remain-host-owned`.

- Supersedes `cli/mcps/secret-namespaces-include-local-and-source-identity`.

## Evidence

Memory checks using decision-table, example (per-change).

Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.

## Verification

- [Acceptance memory checks in credentials-remain-host-owned.test.ts](<../../packages/core/workspace-kernel/src/agent-adapters/mcps/credentials-remain-host-owned.test.ts>)
- [Additional process checks in workspace-mcp-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/credentials-remain-host-owned.requirement.spec.md#mcp-credentials-remain-owned-by-the-native-host>)
