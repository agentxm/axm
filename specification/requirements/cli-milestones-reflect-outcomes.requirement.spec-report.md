---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/milestones-reflect-outcomes.requirement.spec.md#friendly-terminal-milestones-reflect-the-actual-outcome"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Friendly terminal milestones reflect the actual outcome

## Statement

With emoji enabled, AXM shall greet a person starting interactive workspace setup and reserve celebratory marks for confirmed new workspaces and newly published releases, withholding them from quiet output, previews, warnings and incomplete outcomes.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/milestones-reflect-outcomes`.

- [`cli/operation-review-reports-proposals`](<cli-operation-review-reports-proposals.requirement.spec-report.md>)

- [`cli/quiet-keeps-actionable-results`](<cli-quiet-keeps-actionable-results.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

The rendered human views decide how to present the supplied setup, publication and operation outcomes.

## Verification

- [Memory checks in milestones-reflect-outcomes.test.ts](<../../apps/cli/src/milestones-reflect-outcomes.test.ts>)

---

[View source](<../../specs/requirements/cli/milestones-reflect-outcomes.requirement.spec.md#friendly-terminal-milestones-reflect-the-actual-outcome>)
