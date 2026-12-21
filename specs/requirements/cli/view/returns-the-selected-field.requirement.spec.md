---
type: requirement-spec
id: cli_view_returns-the-selected-field
verification:
  - name: "Platform checks in returns-the-selected-field.test.ts"
    source: ../../../../apps/cli/src/root/view/returns-the-selected-field.test.ts
---

# View can return one selected metadata field

## Statement

When a caller selects a supported extension metadata field, AXM shall return that field's bare value alone in its machine result; when the selected field is not a reportable field, or the extension carries no value for it, AXM shall refuse the request without emitting a successful result.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/returns-the-selected-field`.

- [`apps/cli/src/root/view/handler.ts`](../../../../apps/cli/src/root/view/handler.ts)

- [`cli/view/reports-missing-targets-and-fields`](reports-missing-targets-and-fields.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
