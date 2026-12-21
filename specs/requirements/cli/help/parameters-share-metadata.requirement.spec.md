---
type: requirement-spec
id: cli_help_parameters-share-metadata
verification:
  - name: "Memory checks in parameters-share-metadata.test.ts"
    source: ../../../../apps/cli/src/root/help/parameters-share-metadata.test.ts
---

# Human help and machine references share parameter facts

## Statement

Command help, machine help, and the CLI reference shall describe each parameter through one schema with its name, aliases, type, requiredness, description, value name, repeat bounds, choices, default, and numeric range when applicable. Choice sets of at most twelve shall render inline; larger choice sets shall reference their help while machine records retain every choice. Human facts shall follow choices or range, default, repeatable, and required, without marking optional arguments as required. Usage shall put flags before leaf positionals, and group usage shall name a subcommand. Every workspace scope flag shall share its description, choices, and default.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/parameters-share-metadata`.

## Evidence

Memory checks using contract, decision-table (per-change).
