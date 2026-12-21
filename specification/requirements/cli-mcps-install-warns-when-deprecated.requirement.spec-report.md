---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/install/warns-when-deprecated.requirement.spec.md#direct-mcp-installation-warns-about-deprecation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Direct MCP installation warns about deprecation

## Statement

Installing a deprecated Registry MCP connection directly shall report its deprecation in the planned step and in the preview result without blocking the install.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/install/warns-when-deprecated`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in warns-when-deprecated.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/mcp-connections/warns-when-deprecated.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/install/warns-when-deprecated.requirement.spec.md#direct-mcp-installation-warns-about-deprecation>)
