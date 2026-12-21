---
type: requirement-spec
id: cli_environment_booleans-use-one-grammar
verification:
  - name: "Memory checks in environment-booleans-use-one-grammar.test.ts"
    source: ../../../../apps/cli/src/environment-booleans-use-one-grammar.test.ts
---

# AXM on/off environment inputs use one vocabulary

## Statement

Every AXM on/off environment variable shall enable on exact 1 or true, disable on exact 0 or false, and use its documented default for any other value or absence. Standard environment inputs and multi-valued mode selectors retain their own vocabularies.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/environment/booleans-use-one-grammar`.

- [`cli/ascii-human-output-preserves-content`](../ascii-human-output-preserves-content.requirement.spec.md)

- [`cli/environment-disables-startup-update-check`](../environment-disables-startup-update-check.requirement.spec.md)

## Evidence

Memory checks using decision-table (per-change).
