---
type: requirement-spec
id: cli_denials_plan-limit-refusals-preserve-upgrade-links
verification:
  - name: "Memory checks in plan-limit-refusals-preserve-upgrade-links.test.ts"
    source: ../../../../packages/supporting/registry-client/src/plan-limit-refusals-preserve-upgrade-links.test.ts
---

# A plan-limit refusal preserves its upgrade link

## Statement

When the Registry refuses publication or a visibility change because a plan limit was reached, AXM shall offer the HTTP or HTTPS upgrade link in that refusal's details as the recovery and shall not turn a missing or invalid URL into a link.

## Applies to

**Targets:** [Registry Client](../../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/denials/plan-limit-refusals-preserve-upgrade-links`.

## Evidence

Memory checks using example (per-change).
