---
type: requirement-spec
id: cli_mcps_adoption-and-import-are-distinct
verification:
  - name: "Process checks in mcp-adoption-and-import-are-distinct.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/mcp-adoption-and-import-are-distinct.e2e.test.ts
---

# MCP adoption and extension import have separate command grammars

## Statement

The mcps adopt command shall adopt selected native servers as inline entries in project or user scope. The mcps import command shall convert only the native server selected by its required name positional into the required project-workspace target extension, disabled unless --enable is supplied. Both routes shall preview without writes. Import shall refuse a missing or conflicting selection and native commands that cannot be represented losslessly. An import missing a required positional shall fail as a usage error before reading workspace state.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/adoption-and-import-are-distinct`.

- [`cli/mcps/adopt/selected-batch-is-atomic`](adopt/selected-batch-is-atomic.requirement.spec.md)

- [`cli/mcps/adopt/preview-is-pure`](adopt/preview-is-pure.requirement.spec.md)

- [`cli/mcps/import/creates-authored-extension-from-native-server`](import/creates-authored-extension-from-native-server.requirement.spec.md)

- [`cli/mcps/import/extension-enablement-is-explicit`](import/extension-enablement-is-explicit.requirement.spec.md)

## Evidence

Process checks using example, decision-table (per-change).

Only the built CLI establishes that the two published routes parse different inputs, select the intended native server, and preserve unselected content.
