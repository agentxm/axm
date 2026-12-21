---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/reference-asset-reflects-command-tree.requirement.spec.md#the-command-reference-reflects-the-released-cli"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The command reference reflects the released CLI

## Statement

Each AXM release shall provide a deterministic, schema-versioned command-reference document containing every registered command and its CLI-owned names, aliases, descriptions, examples, arguments, options and choices, and generation shall fail when required command metadata is missing.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `cli/reference-asset-reflects-command-tree`.

- [`cli/command-help-is-complete`](<cli-command-help-is-complete.requirement.spec-report.md>)

## Evidence

Repository checks using contract, example (per-change).

The default execution reads committed generated reference and schema artifacts and compares them with the registered command tree and production generator.

## Verification

- [Repository checks in cli-reference-asset-reflects-command-tree.test.ts](<../../apps/cli/src/cli-reference-asset-reflects-command-tree.test.ts>)

---

[View source](<../../specs/requirements/cli/reference-asset-reflects-command-tree.requirement.spec.md#the-command-reference-reflects-the-released-cli>)
