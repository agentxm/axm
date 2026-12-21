---
type: requirement-spec
id: cli_verify_selection-is-exact-and-explicit
verification:
  - name: "Acceptance memory checks in selection-is-exact-and-explicit.test.ts"
    source: ../../../../apps/cli/src/root/verify/selection-is-exact-and-explicit.test.ts
  - name: "Additional process checks in verify-published-releases.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/verify-published-releases.e2e.test.ts
---

# Verify selects only exact releases or one publish result

## Statement

Verify shall select releases only from exact versioned references or from one publish result, accept an expected integrity only with a single exact reference, show contextual usage when nothing is selected, and refuse a range, tag, bare name, unknown type or mixed selection as a usage error before any Registry request.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An unsuccessful check must be distinguishable from a verified result before a caller can rely on it.

### Origin

Established as `cli/verify/selection-is-exact-and-explicit`.

## Evidence

Memory checks using decision-table, example (per-change).

The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.
