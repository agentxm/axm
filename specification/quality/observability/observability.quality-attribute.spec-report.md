---
generated_by: dotspec
type: system-quality-attribute-spec-report
source: "../../../specs/quality/observability/observability.quality-attribute.spec.md#observability"
---
[AXM](<../../axm.system.spec-report.md>) › [Quality attributes](<../../axm.system.spec-report.md#quality-attributes>)

# Observability

## Definition

From one CLI invocation, a contributor should be able to explain what AXM decided, what
happened, where the user waited, and which parts of that explanation remain uncertain.

- For an unexpected outcome, identify the command, mode, and decision that explains
  it. After a failed write, compare the reported rollback or recovery with the workspace.
- For a slow operation, account for time from the user's perspective. Two concurrent
  Registry requests can each take a second while delaying exit by only one second. Use a
  controlled delay and an independent clock to check attribution.
- State what the capture establishes. A matching set of exported spans can establish
  delivery even when an overflow makes a work count incomplete. Report an unknown count
  as unknown. Keep private inputs out of diagnostics and preserve the command's ordinary
  outcome if export fails.

Per-call tracing and attribution to individual source locations are tools for investigating
a specific question. Make either a standing check only when it protects a named behavior
or work bound. The [local tracing guide](<../../../contributing/guides/local-tracing.md>) owns
capture, inspection, and known limits. The [observability budgets](<../../../benchmarks/observability-budgets.json>)
own instrumentation overhead. User-visible latency targets live in [Performance](<../performance/performance.quality-attribute.spec-report.md>).

---

[View source](<../../../specs/quality/observability/observability.quality-attribute.spec.md#observability>)
