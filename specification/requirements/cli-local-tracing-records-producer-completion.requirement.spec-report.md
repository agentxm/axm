---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/local-tracing-records-producer-completion.requirement.spec.md#diagnostic-receipts-distinguish-completed-production-from-trace-identity"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Diagnostic receipts distinguish completed production from trace identity

## Statement

An explicitly requested local trace receipt shall identify disabled or incomplete capture and completed production with its admitted command route and exact retained span set, explicit detail selection and complete aggregate payload multiset separately from product success and collector delivery, recording diagnostic losses without changing the product outcome.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/local-tracing-records-producer-completion`.

## Evidence

Platform checks using example (per-change).

The real OTLP exporter sends to a loopback receiver and the invocation owns a real exclusive receipt file.

## Verification

- [Platform checks in local-tracing-records-producer-completion.test.ts](<../../apps/cli/src/cli-runtime/local-tracing-records-producer-completion.test.ts>)

---

[View source](<../../specs/requirements/cli/local-tracing-records-producer-completion.requirement.spec.md#diagnostic-receipts-distinguish-completed-production-from-trace-identity>)
