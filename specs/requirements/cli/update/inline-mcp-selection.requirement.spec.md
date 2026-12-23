---
type: requirement-spec
id: cli_update_inline-mcp-selection
verification:
  - name: "Platform checks in inline-mcp-selection.test.ts"
    source: ../../../../apps/cli/src/root/update/inline-mcp-selection.test.ts
---

# Inline MCP connections stay outside extension updates

## Statement

Update and reinstall, in preview and apply, shall exclude inline MCP connections from the extensions they update, count and report in progress, explain how to edit and sync connections explicitly named without a source filter in both human and machine results, and succeed without changes when only inline connections are selected.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/inline-mcp-selection`.

- [`cli/update/selects-configured-sources`](selects-configured-sources.requirement.spec.md)

- [`cli/mcps/inline-entries-are-authoritative-as-authored`](../mcps/inline-entries-are-authoritative-as-authored.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

The root and typed handlers run over temporary native workspaces with captured human reports, JSON documents and progress streams.
