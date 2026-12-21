---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/install/local-name-requests-are-validated-before-any-change.requirement.spec.md#locally-named-mcp-install-requests-are-validated-before-any-workspace-change"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Locally named MCP install requests are validated before any workspace change

## Statement

When an MCP install names a local connection, AXM shall reject the request before any workspace change, with an error naming the violated rule, if the local name is invalid, the name is already owned by a different source, or the requested version constraint does not intersect the constraints the source's other origins already declare.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/install/local-name-requests-are-validated-before-any-change`.

- [`cli/mcps/install/local-connection-names-share-source-resolution`](<cli-mcps-install-local-connection-names-share-source-resolution.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table, example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in local-name-requests-are-validated-before-any-change.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/mcp-connections/local-name-requests-are-validated-before-any-change.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/install/local-name-requests-are-validated-before-any-change.requirement.spec.md#locally-named-mcp-install-requests-are-validated-before-any-workspace-change>)
