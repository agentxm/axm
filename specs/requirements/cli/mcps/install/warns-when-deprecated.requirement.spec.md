---
type: requirement-spec
id: cli_mcps_install_warns-when-deprecated
verification:
  - name: "Platform checks in warns-when-deprecated.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/mcp-connections/warns-when-deprecated.test.ts
---

# Direct MCP installation warns about deprecation

## Statement

Installing a deprecated Registry MCP connection directly shall report its deprecation in the planned step and in the preview result without blocking the install.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../../axm.system.spec.md#extension-adoption)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/install/warns-when-deprecated`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
