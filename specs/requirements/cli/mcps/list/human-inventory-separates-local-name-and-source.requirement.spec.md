---
type: requirement-spec
id: cli_mcps_list_human-inventory-separates-local-name-and-source
verification:
  - name: "Platform checks in human-inventory-separates-local-name-and-source.test.ts"
    source: ../../../../../apps/cli/src/root/mcps/list/human-inventory-separates-local-name-and-source.test.ts
---

# The human MCP inventory shows local name and source as separate columns

## Statement

When listing MCP connections, AXM shall count each local name once and present local names, sources and available package versions as separate columns so connections sharing one source remain individually identifiable.

## Applies to

**Targets:** [AXM CLI](../../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/list/human-inventory-separates-local-name-and-source`.

- [`cli/mcps/list/local-name-source-and-resolution-are-distinct`](local-name-source-and-resolution-are-distinct.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
