---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/quiet-keeps-actionable-results.requirement.spec.md#quiet-output-keeps-the-facts-needed-to-act"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Quiet output keeps the facts needed to act

## Statement

Quiet human output shall suppress routine activity and successful item detail while retaining requested values, required instructions, a concise disposition, and the identities, available reasons, safe correlation facts and recovery needed to act on unsuccessful or unconfirmed work.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/quiet-keeps-actionable-results`.

- [`cli/diagnostic-controls-select-the-requested-detail`](<cli-diagnostic-controls-select-the-requested-detail.requirement.spec-report.md>)

- [`cli/unsettled-units-state-their-reason`](<cli-unsettled-units-state-their-reason.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in quiet-keeps-actionable-results.test.ts](<../../apps/cli/src/screen/quiet-keeps-actionable-results.test.ts>)

---

[View source](<../../specs/requirements/cli/quiet-keeps-actionable-results.requirement.spec.md#quiet-output-keeps-the-facts-needed-to-act>)
