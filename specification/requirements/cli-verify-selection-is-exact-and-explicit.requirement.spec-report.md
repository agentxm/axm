---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/verify/selection-is-exact-and-explicit.requirement.spec.md#verify-selects-only-exact-releases-or-one-publish-result"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Verify selects only exact releases or one publish result

## Statement

Verify shall select releases only from exact versioned references or from one publish result, accept an expected integrity only with a single exact reference, show contextual usage when nothing is selected, and refuse a range, tag, bare name, unknown type or mixed selection as a usage error before any Registry request.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An unsuccessful check must be distinguishable from a verified result before a caller can rely on it.

### Origin

Established as `cli/verify/selection-is-exact-and-explicit`.

## Evidence

Memory checks using decision-table, example (per-change).

The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.

## Verification

- [Acceptance memory checks in selection-is-exact-and-explicit.test.ts](<../../apps/cli/src/root/verify/selection-is-exact-and-explicit.test.ts>)
- [Additional process checks in verify-published-releases.e2e.test.ts](<../../apps/cli-e2e/src/verify-published-releases.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/verify/selection-is-exact-and-explicit.requirement.spec.md#verify-selects-only-exact-releases-or-one-publish-result>)
