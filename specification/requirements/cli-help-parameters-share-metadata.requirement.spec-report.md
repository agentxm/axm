---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/parameters-share-metadata.requirement.spec.md#human-help-and-machine-references-share-parameter-facts"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Human help and machine references share parameter facts

## Statement

Command help, machine help, and the CLI reference shall describe each parameter through one schema with its name, aliases, type, requiredness, description, value name, repeat bounds, choices, default, and numeric range when applicable. Choice sets of at most twelve shall render inline; larger choice sets shall reference their help while machine records retain every choice. Human facts shall follow choices or range, default, repeatable, and required, without marking optional arguments as required. Usage shall put flags before leaf positionals, and group usage shall name a subcommand. Every workspace scope flag shall share its description, choices, and default.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/parameters-share-metadata`.

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in parameters-share-metadata.test.ts](<../../apps/cli/src/root/help/parameters-share-metadata.test.ts>)

---

[View source](<../../specs/requirements/cli/help/parameters-share-metadata.requirement.spec.md#human-help-and-machine-references-share-parameter-facts>)
