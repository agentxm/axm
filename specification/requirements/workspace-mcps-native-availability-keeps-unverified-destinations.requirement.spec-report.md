---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/mcps/native-availability-keeps-unverified-destinations.requirement.spec.md#mcp-availability-preserves-every-destination-and-unresolved-native-support"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP availability preserves every destination and unresolved native support

## Statement

AXM shall distinguish unavailable native MCP support from known support whose writer or destination is unverified, retain every selected native destination in its plan, and never report an unresolved destination as current or successfully removed.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/mcps/native-availability-keeps-unverified-destinations`.

## Evidence

Platform checks using example, decision-table (per-change).

Captured native configuration roots and temporary files distinguish unresolved paths from absent native output.

## Verification

- [Platform checks in native-mcp-availability.test.ts](<../../packages/core/workspace-kernel/src/projection/mcps/native-mcp-availability.test.ts>)

---

[View source](<../../specs/requirements/workspace/mcps/native-availability-keeps-unverified-destinations.requirement.spec.md#mcp-availability-preserves-every-destination-and-unresolved-native-support>)
