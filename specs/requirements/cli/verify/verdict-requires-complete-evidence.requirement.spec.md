---
type: requirement-spec
id: cli_verify_verdict-requires-complete-evidence
verification:
  - name: "Acceptance memory checks in verdict-requires-complete-evidence.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/verification/verdict-requires-complete-evidence.test.ts
  - name: "Additional process checks in verify-published-releases.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/verify-published-releases.e2e.test.ts
---

# Release verification passes only on complete satisfied evidence

## Statement

Verify shall return a positive verdict only when every applicable assessment of every selected release is complete and satisfied, treat a yanked version as present, report a negative or incomplete verification as a completed result that is not ok, and fail with the existing error contract instead of a verdict when no selected release yields any Registry observation.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

An unsuccessful check must be distinguishable from a verified result before a caller can rely on it.

### Origin

Established as `cli/verify/verdict-requires-complete-evidence`.

## Evidence

Memory checks using decision-table, example (per-change).

The verdict is a pure decision over assessments, and the use case runs over a recording Registry port; the production Registry client, archive cache, process exit and envelope need separate evidence.

The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.
