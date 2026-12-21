---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/local-tracing-summarizes-work.requirement.spec.md#default-summaries-preserve-work-accounting-as-item-counts-grow"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Default summaries preserve work accounting as item counts grow

## Statement

Local tracing shall aggregate completed work by stable operation ownership and bounded semantic dimensions, preserving exact counts, known measured totals and measurement coverage in summary and explicitly selected detail modes without constructing per-occurrence summary spans or allocating a summary group for every repeated item.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/local-tracing-summarizes-work`.

## Evidence

Platform checks using example (per-change).

The real exporter sends observed filesystem-port calls to a loopback OTLP receiver; independent adapter records own the expected calls and bytes.

## Verification

- [Platform checks in local-tracing-summarizes-work.test.ts](<../../apps/cli/src/cli-runtime/local-tracing-summarizes-work.test.ts>)

## Related specifications

**Quality attribute**

- [Performance](<../quality/performance/performance.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/local-tracing-summarizes-work.requirement.spec.md#default-summaries-preserve-work-accounting-as-item-counts-grow>)
