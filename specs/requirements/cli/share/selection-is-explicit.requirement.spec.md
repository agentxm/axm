---
type: requirement-spec
id: cli_share_selection-is-explicit
verification:
  - name: "Memory checks in selection-is-explicit.test.ts"
    source: ../../../../apps/cli/src/root/share/selection-is-explicit.test.ts
---

# Share selects one ecosystem and uses the global execution directory

## Statement

Share and discover shall take no directory positional, and share shall expose one optional, nonrepeatable --ecosystem choice over supported package metadata ecosystems. Both routes shall use the execution directory selected by global -C.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/share/selection-is-explicit`.

- [`cli/commands-use-selected-directory`](../commands-use-selected-directory.requirement.spec.md)

## Evidence

Memory checks using contract, decision-table (per-change).
