---
type: requirement-spec
id: cli_local-tracing-summarizes-work
quality_attributes: [performance]
verification:
  - name: "Platform checks in local-tracing-summarizes-work.test.ts"
    source: ../../../apps/cli/src/cli-runtime/local-tracing-summarizes-work.test.ts
---

# Default summaries preserve work accounting as item counts grow

## Statement

Local tracing shall aggregate completed work by stable operation ownership and bounded semantic dimensions, preserving exact counts, known measured totals and measurement coverage in summary and explicitly selected detail modes without constructing per-occurrence summary spans or allocating a summary group for every repeated item.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/local-tracing-summarizes-work`.

## Evidence

Platform checks using example (per-change).

The real exporter sends observed filesystem-port calls to a loopback OTLP receiver; independent adapter records own the expected calls and bytes.
