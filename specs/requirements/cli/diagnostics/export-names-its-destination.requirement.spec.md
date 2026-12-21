---
type: requirement-spec
id: cli_diagnostics_export-names-its-destination
verification:
  - name: "Memory checks in export-names-its-destination.test.ts"
    source: ../../../../apps/cli/src/root/diagnostics/export-names-its-destination.test.ts
---

# Diagnostic export names its source and destination as positionals

## Statement

Diagnostic export shall require the diagnostic ID and destination as positionals, followed by no further positional inputs, and require --review-sha256 for the reviewed record. Help shall identify the destination as a new local file that is never uploaded and identify the review hash as required.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Privacy and consent](../../../axm.system.spec.md#privacy-and-consent)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `cli/diagnostics/export-names-its-destination`.

- [`system/reliability/failure-diagnostics-can-be-reviewed-and-exported`](../../system/reliability/failure-diagnostics-can-be-reviewed-and-exported.requirement.spec.md)

## Evidence

Memory checks using contract (per-change).
