---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/release-publication-reuses-identical-content.requirement.spec.md#release-reruns-reuse-only-identical-published-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release reruns reuse only identical published content

## Statement

A rerun of one release coordinate shall verify and reuse identical published content, publish missing outputs and reject conflicting bytes or failed existence queries without overwriting published outputs.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-publication-reuses-identical-content`.

## Evidence

Repository checks using contract (per-change).

Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.

**test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-github-release-api.test.ts, scripts/release-homebrew.test.ts)**. Exercises absent and identical outputs, integrity conflicts, failed existence reads, and partial publication reruns.

## Verification

- [Repository checks in release-publication-reuses-identical-content.test.ts](<../../scripts/release-publication-reuses-identical-content.test.ts>)

---

[View source](<../../specs/requirements/system/process/release-publication-reuses-identical-content.requirement.spec.md#release-reruns-reuse-only-identical-published-content>)
