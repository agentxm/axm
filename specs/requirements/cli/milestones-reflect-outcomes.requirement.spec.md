---
type: requirement-spec
id: cli_milestones-reflect-outcomes
verification:
  - name: "Memory checks in milestones-reflect-outcomes.test.ts"
    source: ../../../apps/cli/src/milestones-reflect-outcomes.test.ts
---

# Friendly terminal milestones reflect the actual outcome

## Statement

With emoji enabled, AXM shall greet a person starting interactive workspace setup and reserve celebratory marks for confirmed new workspaces and newly published releases, withholding them from quiet output, previews, warnings and incomplete outcomes.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/milestones-reflect-outcomes`.

- [`cli/operation-review-reports-proposals`](operation-review-reports-proposals.requirement.spec.md)

- [`cli/quiet-keeps-actionable-results`](quiet-keeps-actionable-results.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

The rendered human views decide how to present the supplied setup, publication and operation outcomes.
