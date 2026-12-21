---
type: requirement-spec
id: cli_local-tracing-preserves-outcomes
quality_attributes: [reliability]
verification:
  - name: "Acceptance platform checks in local-tracing-preserves-outcomes.test.ts"
    source: ../../../apps/cli/src/cli-runtime/local-tracing-preserves-outcomes.test.ts
  - name: "Additional binary checks in binary-local-tracing.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts
---

# Local exporter failures cannot change the command outcome

## Statement

Local tracing shall preserve the command's output, result, and exit status when export fails, flush on normal shutdown within a bounded timeout, and perform no additional product reads to enrich traces.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/local-tracing-preserves-outcomes`.

## Evidence

Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.

Platform checks using example (per-change).

Successful and failing Effects run through the real exporter against rejecting and stalled loopback collectors with the live clock.
