---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/check/inline-connection-evidence.requirement.spec.md#local-checks-and-inspection-identify-inline-mcp-connections"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local checks and inspection identify inline MCP connections

## Statement

Check shall count local MCP connections separately from extensions. Show shall identify the editing location and agent configuration status of an inline connection without presenting package content, version or lockfile fields.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/inline-connection-evidence`.

- [`cli/mcps/list/local-name-source-and-resolution-are-distinct`](<cli-mcps-list-local-name-source-and-resolution-are-distinct.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Local checks observe native agent configuration and render inspection evidence from a temporary project.

## Verification

- [Platform checks in inline-connection-evidence.test.ts](<../../apps/cli/src/root/check/inline-connection-evidence.test.ts>)

---

[View source](<../../specs/requirements/cli/check/inline-connection-evidence.requirement.spec.md#local-checks-and-inspection-identify-inline-mcp-connections>)
