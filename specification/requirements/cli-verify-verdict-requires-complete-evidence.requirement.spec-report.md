---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/verify/verdict-requires-complete-evidence.requirement.spec.md#release-verification-passes-only-on-complete-satisfied-evidence"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release verification passes only on complete satisfied evidence

## Statement

Verify shall return a positive verdict only when every applicable assessment of every selected release is complete and satisfied, treat a yanked version as present, report a negative or incomplete verification as a completed result that is not ok, and fail with the existing error contract instead of a verdict when no selected release yields any Registry observation.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

An unsuccessful check must be distinguishable from a verified result before a caller can rely on it.

### Origin

Established as `cli/verify/verdict-requires-complete-evidence`.

## Evidence

Memory checks using decision-table, example (per-change).

The verdict is a pure decision over assessments, and the use case runs over a recording Registry port; the production Registry client, archive cache, process exit and envelope need separate evidence.

The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.

## Verification

- [Acceptance memory checks in verdict-requires-complete-evidence.test.ts](<../../packages/core/workspace-features/src/publishing/verification/verdict-requires-complete-evidence.test.ts>)
- [Additional process checks in verify-published-releases.e2e.test.ts](<../../apps/cli-e2e/src/verify-published-releases.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/verify/verdict-requires-complete-evidence.requirement.spec.md#release-verification-passes-only-on-complete-satisfied-evidence>)
