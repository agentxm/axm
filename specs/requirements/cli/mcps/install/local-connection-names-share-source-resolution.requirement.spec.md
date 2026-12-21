---
type: requirement-spec
id: cli_mcps_install_local-connection-names-share-source-resolution
verification:
  - name: "Acceptance platform checks in local-connection-names-share-source-resolution.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/mcp-connections/local-connection-names-share-source-resolution.test.ts
  - name: "Additional process checks in workspace-mcp-observations.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts
---

# One registry MCP source supports multiple independently named local connections

## Statement

Installing a Registry, Git, or local-path MCP extension under a local name with --as shall add one connection per name, sharing one accepted resolution per source, and shall use each local name verbatim as the agent-native key; updating or reinstalling any of those connections shall match its own accepted source rather than conflict with it.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../../axm.system.spec.md#extension-adoption)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/install/local-connection-names-share-source-resolution`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
