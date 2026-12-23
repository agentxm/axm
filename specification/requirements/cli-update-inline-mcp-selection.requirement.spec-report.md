---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/inline-mcp-selection.requirement.spec.md#inline-mcp-connections-stay-outside-extension-updates"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Inline MCP connections stay outside extension updates

## Statement

Update and reinstall, in preview and apply, shall exclude inline MCP connections from the extensions they update, count and report in progress, explain how to edit and sync connections explicitly named without a source filter in both human and machine results, and succeed without changes when only inline connections are selected.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/inline-mcp-selection`.

- [`cli/update/selects-configured-sources`](<cli-update-selects-configured-sources.requirement.spec-report.md>)

- [`cli/mcps/inline-entries-are-authoritative-as-authored`](<cli-mcps-inline-entries-are-authoritative-as-authored.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table, example (per-change).

The root and typed handlers run over temporary native workspaces with captured human reports, JSON documents and progress streams.

## Verification

- [Platform checks in inline-mcp-selection.test.ts](<../../apps/cli/src/root/update/inline-mcp-selection.test.ts>)

---

[View source](<../../specs/requirements/cli/update/inline-mcp-selection.requirement.spec.md#inline-mcp-connections-stay-outside-extension-updates>)
