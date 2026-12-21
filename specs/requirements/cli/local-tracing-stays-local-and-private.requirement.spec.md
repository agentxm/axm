---
type: requirement-spec
id: cli_local-tracing-stays-local-and-private
quality_attributes: [security]
verification:
  - name: "Acceptance platform checks in local-tracing-stays-local-and-private.test.ts"
    source: ../../../apps/cli/src/cli-runtime/local-tracing-stays-local-and-private.test.ts
  - name: "Additional binary checks in binary-local-tracing.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts
---

# Local tracing requires explicit activation and excludes private inputs

## Statement

Diagnostic tracing shall create an exporter only after explicit process-level activation, send only to a local endpoint independently of product telemetry, and exclude secrets, content, raw arguments, sensitive paths, and automatic error details from exported data.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Privacy and consent](../../axm.system.spec.md#privacy-and-consent)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `cli/local-tracing-stays-local-and-private`.

## Evidence

Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.

Platform checks using example (per-change).

The actual exporter is observed at a real loopback HTTP receiver, including rejected and redirected endpoints.
