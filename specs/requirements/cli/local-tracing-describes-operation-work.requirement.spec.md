---
type: requirement-spec
id: cli_local-tracing-describes-operation-work
verification:
  - name: "Acceptance platform checks in local-tracing-describes-operation-work.test.ts"
    source: ../../../apps/cli/src/cli-runtime/local-tracing-describes-operation-work.test.ts
  - name: "Additional binary checks in binary-local-tracing.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts
---

# Local traces nest actual work under its operation

## Statement

An explicitly activated local trace shall represent an invocation and its meaningful operation phases with correctly nested spans, distinguishing actual work from reuse, admission latency from proven contention, and complete Registry requests from header arrival without reporting every implementation helper. Automatic and explicit archive-cache pruning shall expose causal scan intervals with observed inventory and removal results; physical scan work shall retain its exact scan owner.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/local-tracing-describes-operation-work`.

## Evidence

Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.

Platform checks using example (per-change).

The real Effect OTLP exporter sends completed spans to a loopback HTTP receiver.
