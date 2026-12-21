---
type: requirement-spec
id: cli_help_parameter-grammar-is-explicit
verification:
  - name: "Memory checks in parameter-grammar-is-explicit.test.ts"
    source: ../../../../apps/cli/src/root/help/parameter-grammar-is-explicit.test.ts
---

# Parameter help distinguishes names, FQNs, selectors and query defaults

## Statement

FQN help shall name the @owner/<plural-type>/<name> form. Type verbs shall name their subject and action, distinguish activation names or FQNs from uninstall names or globs, and state that creation names omit owners. Local show shall accept repeated exact names or identities, or explicitly selected paths or the complete inventory. Pack add and remove shall use a name slot for configured pack names or unique configured FQNs, with installed-member selection for add and declared-dependency selection for remove. Typed update shall state its omitted selection. Query shorthand help shall name its canonical metadata or lifecycle form and its unset defaults. Page cursors shall name continuation, token revoke shall use ID, and dependency qualifiers shall state only-with, required-when, implied or excluded inputs.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Knowledge access](../../../axm.system.spec.md#knowledge-access)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/parameter-grammar-is-explicit`.

- [`cli/help/parameters-share-metadata`](parameters-share-metadata.requirement.spec.md)

## Evidence

Memory checks using contract, decision-table (per-change).
