---
type: requirement-spec
id: cli_reference-asset-reflects-command-tree
verification:
  - name: "Repository checks in cli-reference-asset-reflects-command-tree.test.ts"
    source: ../../../apps/cli/src/cli-reference-asset-reflects-command-tree.test.ts
---

# The command reference reflects the released CLI

## Statement

Each AXM release shall provide a deterministic, schema-versioned command-reference document containing every registered command and its CLI-owned names, aliases, descriptions, examples, arguments, options and choices, and generation shall fail when required command metadata is missing.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `cli/reference-asset-reflects-command-tree`.

- [`cli/command-help-is-complete`](command-help-is-complete.requirement.spec.md)

## Evidence

Repository checks using contract, example (per-change).

The default execution reads committed generated reference and schema artifacts and compares them with the registered command tree and production generator.
