---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/release-workflow-reports-publication-state.requirement.spec.md#release-results-distinguish-distribution-and-verification-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release results distinguish distribution and verification state

## Statement

The canonical release workflow shall report the exact candidate and every publication and verification result, distinguishing completed releases, incomplete attempts and superseded candidates.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-workflow-reports-publication-state`.

## Evidence

Repository checks using contract (per-change).

Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.

**test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-homebrew.test.ts)**. Exercises publication boundary outcomes, bounded readback after ambiguous owner responses, and no repeated conditional mutation.

## Verification

- [Repository checks in release-workflow-reports-publication-state.test.ts](<../../scripts/release-workflow-reports-publication-state.test.ts>)

---

[View source](<../../specs/requirements/system/process/release-workflow-reports-publication-state.requirement.spec.md#release-results-distinguish-distribution-and-verification-state>)
