---
type: requirement-spec
id: cli_telemetry_product-activity-events-represent-usable-outcomes
verification:
  - name: "Memory checks in product-activity-telemetry.test.ts"
    source: ../../../../apps/cli/src/cli-runtime/product-activity-telemetry.test.ts
---

# Product activity events represent usable outcomes

## Statement

When an operator opts in to usage telemetry, an eligible applied product activity shall emit one linked start and finish lifecycle, shall mark activation only after a real usable install or enabling configuration changed durable state, shall exclude preview, no-op, cancellation, failure, and publication from consumer activation, and shall not let a retry reset the cohort boundary.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Privacy and consent](../../../axm.system.spec.md#privacy-and-consent)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/telemetry/product-activity-events-represent-usable-outcomes`.

- [`system/security/telemetry-consent-and-precedence`](../../system/security/telemetry-consent-and-precedence.requirement.spec.md)

## Evidence

Memory checks using contract, decision-table, example (per-change).
