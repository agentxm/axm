---
type: requirement-spec
id: cli_quiet-keeps-actionable-results
verification:
  - name: "Memory checks in quiet-keeps-actionable-results.test.ts"
    source: ../../../apps/cli/src/screen/quiet-keeps-actionable-results.test.ts
---

# Quiet output keeps the facts needed to act

## Statement

Quiet human output shall suppress routine activity and successful item detail while retaining requested values, required instructions, a concise disposition, and the identities, available reasons, safe correlation facts and recovery needed to act on unsuccessful or unconfirmed work.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/quiet-keeps-actionable-results`.

- [`cli/diagnostic-controls-select-the-requested-detail`](diagnostic-controls-select-the-requested-detail.requirement.spec.md)

- [`cli/unsettled-units-state-their-reason`](unsettled-units-state-their-reason.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
