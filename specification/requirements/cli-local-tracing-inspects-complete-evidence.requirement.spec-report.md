---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/local-tracing-inspects-complete-evidence.requirement.spec.md#trace-inspection-verifies-diagnostic-evidence-independently-of-product-success"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Trace inspection verifies diagnostic evidence independently of product success

## Statement

Local trace inspection shall certify an invocation only when the received command identity, selected span set, and typed aggregate facts agree with completed producer accounting and supplied independent work and ownership expectations, preserving unmeasured counters as unknown, excluding unadmitted receiver fields, and refusing incomplete or inconsistent evidence.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/local-tracing-inspects-complete-evidence`.

## Evidence

Memory checks using example (per-change).

The production inspector validates controlled receipt and receiver documents against independent fixture expectations; these cases prove verification decisions, not actual Seq ingestion or complete producer coverage.

## Verification

- [Memory checks in local-tracing-inspects-complete-evidence.test.ts](<../../apps/cli/src/cli-runtime/local-tracing-inspects-complete-evidence.test.ts>)

---

[View source](<../../specs/requirements/cli/local-tracing-inspects-complete-evidence.requirement.spec.md#trace-inspection-verifies-diagnostic-evidence-independently-of-product-success>)
