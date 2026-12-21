---
type: requirement-spec
id: cli_groups-show-help-without-executing
verification:
  - name: "Memory checks in groups-show-help-without-executing.test.ts"
    source: ../../../apps/cli/src/root/shared/groups-show-help-without-executing.test.ts
---

# Command groups expose their leaves without executing an operation

## Statement

Invoking the token or instructions group without a subcommand shall show group help without reading credentials, inspecting workspace state, or executing a mutation. Token inspection shall belong to token show, and instruction-file inspection shall belong to instructions status. Group examples shall name a leaf.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/groups-show-help-without-executing`.

## Evidence

Memory checks using contract, example (per-change).
