---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/parameter-grammar-is-explicit.requirement.spec.md#parameter-help-distinguishes-names-fqns-selectors-and-query-defaults"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Parameter help distinguishes names, FQNs, selectors and query defaults

## Statement

FQN help shall name the @owner/<plural-type>/<name> form. Type verbs shall name their subject and action, distinguish activation names or FQNs from uninstall names or globs, and state that creation names omit owners. Local show shall accept repeated exact names or identities, or explicitly selected paths or the complete inventory. Pack add and remove shall use a name slot for configured pack names or unique configured FQNs, with installed-member selection for add and declared-dependency selection for remove. Typed update shall state its omitted selection. Query shorthand help shall name its canonical metadata or lifecycle form and its unset defaults. Page cursors shall name continuation, token revoke shall use ID, and dependency qualifiers shall state only-with, required-when, implied or excluded inputs.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)
- [Knowledge access](<../goals.md#knowledge-access>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/parameter-grammar-is-explicit`.

- [`cli/help/parameters-share-metadata`](<cli-help-parameters-share-metadata.requirement.spec-report.md>)

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in parameter-grammar-is-explicit.test.ts](<../../apps/cli/src/root/help/parameter-grammar-is-explicit.test.ts>)

---

[View source](<../../specs/requirements/cli/help/parameter-grammar-is-explicit.requirement.spec.md#parameter-help-distinguishes-names-fqns-selectors-and-query-defaults>)
