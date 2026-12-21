---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/release-publication-preserves-newer-versions.requirement.spec.md#release-publication-preserves-newer-distribution-versions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release publication preserves newer distribution versions

## Statement

The canonical release workflow shall serialize publications across tags, retain pending runs when another run arrives and stop an older candidate as superseded when a newer npm latest or Homebrew formula version is observed, without moving those publications backward or attempting historical distribution repair.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-publication-preserves-newer-versions`.

## Evidence

Repository checks using contract (per-change).

Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.

**test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-homebrew.test.ts)**. Exercises older candidates before publication and at owner write boundaries plus equal-version formula conflicts.

## Verification

- [Repository checks in release-publication-preserves-newer-versions.test.ts](<../../scripts/release-publication-preserves-newer-versions.test.ts>)

---

[View source](<../../specs/requirements/system/process/release-publication-preserves-newer-versions.requirement.spec.md#release-publication-preserves-newer-distribution-versions>)
