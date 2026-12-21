---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/verify/is-read-only.requirement.spec.md#release-verification-reads-the-registry-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release verification reads the Registry without changing any state

## Statement

Verify shall send only Registry selection, content admission and archive download requests, and shall not upload, preview or settle a publication, change Registry lifecycle state, or write workspace content, settings, lockfile or native agent state.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

Startup update checks and telemetry are disabled in this isolated fixture; their separately owned delivery does not read the Registry on behalf of verify.

The local archive cache may receive a verified copy; it is reusable acquisition state, not workspace, settings or Registry state.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

An unsuccessful check must be distinguishable from a verified result before a caller can rely on it.

### Origin

Established as `cli/verify/is-read-only`.

- [`docs/architecture/commands/overview.md`](<../../docs/architecture/commands/overview.md>)

## Evidence

Process checks using example (per-change).

Separate CLI processes verify releases from a native workspace while an independent HTTP Registry journals every request and keeps its stored versions, and protected-state snapshots detect workspace, settings and credential writes.

## Verification

- [Process checks in verify-is-read-only.e2e.test.ts](<../../apps/cli-e2e/src/verify-is-read-only.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/verify/is-read-only.requirement.spec.md#release-verification-reads-the-registry-without-changing-any-state>)
