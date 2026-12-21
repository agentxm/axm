---
type: requirement-spec
id: cli_names-yield-width-last
verification:
  - name: "Memory checks in names-yield-width-last.test.ts"
    source: ../../../apps/cli/src/screen/names-yield-width-last.test.ts
---

# A ledger preserves full names at every width

## Statement

A ledger shall preserve the complete identity of each extension, including its publisher, and move the other fields below the name when the row cannot fit.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/names-yield-width-last`.

- [`cli/ledger-width-relocates-values`](ledger-width-relocates-values.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

Layout is a pure function of a document and a terminal width, so the whole obligation is decided in memory.
