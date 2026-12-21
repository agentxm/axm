---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/denials/plan-limit-refusals-preserve-upgrade-links.requirement.spec.md#a-plan-limit-refusal-preserves-its-upgrade-link"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A plan-limit refusal preserves its upgrade link

## Statement

When the Registry refuses publication or a visibility change because a plan limit was reached, AXM shall offer the HTTP or HTTPS upgrade link in that refusal's details as the recovery and shall not turn a missing or invalid URL into a link.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/denials/plan-limit-refusals-preserve-upgrade-links`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in plan-limit-refusals-preserve-upgrade-links.test.ts](<../../packages/supporting/registry-client/src/plan-limit-refusals-preserve-upgrade-links.test.ts>)

---

[View source](<../../specs/requirements/cli/denials/plan-limit-refusals-preserve-upgrade-links.requirement.spec.md#a-plan-limit-refusal-preserves-its-upgrade-link>)
