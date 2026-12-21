---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/list/human-inventory-separates-local-name-and-source.requirement.spec.md#the-human-mcp-inventory-shows-local-name-and-source-as-separate-columns"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The human MCP inventory shows local name and source as separate columns

## Statement

When listing MCP connections, AXM shall count each local name once and present local names, sources and available package versions as separate columns so connections sharing one source remain individually identifiable.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/list/human-inventory-separates-local-name-and-source`.

- [`cli/mcps/list/local-name-source-and-resolution-are-distinct`](<cli-mcps-list-local-name-source-and-resolution-are-distinct.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

## Verification

- [Platform checks in human-inventory-separates-local-name-and-source.test.ts](<../../apps/cli/src/root/mcps/list/human-inventory-separates-local-name-and-source.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/list/human-inventory-separates-local-name-and-source.requirement.spec.md#the-human-mcp-inventory-shows-local-name-and-source-as-separate-columns>)
