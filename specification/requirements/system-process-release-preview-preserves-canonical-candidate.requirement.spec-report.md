---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/release-preview-preserves-canonical-candidate.requirement.spec.md#release-previews-preserve-the-canonical-candidate"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release previews preserve the canonical candidate

## Statement

The explicitly dispatched bootstrap-prerelease mode of the canonical release workflow shall derive a deterministic preview version below the current stable cohort version so bootstrap publication cannot supersede that stable version.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-preview-preserves-canonical-candidate`.

- [`system/process/release-publication-preserves-newer-versions`](<system-process-release-publication-preserves-newer-versions.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in release-preview-version-preserves-candidate.test.ts](<../../scripts/release-preview-version-preserves-candidate.test.ts>)

---

[View source](<../../specs/requirements/system/process/release-preview-preserves-canonical-candidate.requirement.spec.md#release-previews-preserve-the-canonical-candidate>)
