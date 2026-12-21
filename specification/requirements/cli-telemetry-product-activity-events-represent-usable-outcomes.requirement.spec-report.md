---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/telemetry/product-activity-events-represent-usable-outcomes.requirement.spec.md#product-activity-events-represent-usable-outcomes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Product activity events represent usable outcomes

## Statement

When an operator opts in to usage telemetry, an eligible applied product activity shall emit one linked start and finish lifecycle, shall mark activation only after a real usable install or enabling configuration changed durable state, shall exclude preview, no-op, cancellation, failure, and publication from consumer activation, and shall not let a retry reset the cohort boundary.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Privacy and consent](<../goals.md#privacy-and-consent>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/telemetry/product-activity-events-represent-usable-outcomes`.

- [`system/security/telemetry-consent-and-precedence`](<system-security-telemetry-consent-and-precedence.requirement.spec-report.md>)

## Evidence

Memory checks using contract, decision-table, example (per-change).

## Verification

- [Memory checks in product-activity-telemetry.test.ts](<../../apps/cli/src/cli-runtime/product-activity-telemetry.test.ts>)

---

[View source](<../../specs/requirements/cli/telemetry/product-activity-events-represent-usable-outcomes.requirement.spec.md#product-activity-events-represent-usable-outcomes>)
