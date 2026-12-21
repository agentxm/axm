---
type: requirement-spec
id: cli_local-tracing-records-producer-completion
verification:
  - name: "Platform checks in local-tracing-records-producer-completion.test.ts"
    source: ../../../apps/cli/src/cli-runtime/local-tracing-records-producer-completion.test.ts
---

# Diagnostic receipts distinguish completed production from trace identity

## Statement

An explicitly requested local trace receipt shall identify disabled or incomplete capture and completed production with its admitted command route and exact retained span set, explicit detail selection and complete aggregate payload multiset separately from product success and collector delivery, recording diagnostic losses without changing the product outcome.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/local-tracing-records-producer-completion`.

## Evidence

Platform checks using example (per-change).

The real OTLP exporter sends to a loopback receiver and the invocation owns a real exclusive receipt file.
