---
type: requirement-spec
id: cli_mcps_install_local-name-requests-are-validated-before-any-change
verification:
  - name: "Platform checks in local-name-requests-are-validated-before-any-change.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/mcp-connections/local-name-requests-are-validated-before-any-change.test.ts
---

# Locally named MCP install requests are validated before any workspace change

## Statement

When an MCP install names a local connection, AXM shall reject the request before any workspace change, with an error naming the violated rule, if the local name is invalid, the name is already owned by a different source, or the requested version constraint does not intersect the constraints the source's other origins already declare.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/install/local-name-requests-are-validated-before-any-change`.

- [`cli/mcps/install/local-connection-names-share-source-resolution`](local-connection-names-share-source-resolution.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
