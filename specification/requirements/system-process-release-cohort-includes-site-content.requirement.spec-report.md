---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/release-cohort-includes-site-content.requirement.spec.md#release-cohort-includes-public-site-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release cohort includes public site content

## Statement

Each stable release shall publish the three native installers and setup.md guide, the generated agent catalog and CLI reference, and eleven generated JSON Schemas as immutable GitHub Release assets from the exact release commit, in addition to the five native binaries and their binaries-only SHA256SUMS manifest, and shall reject any undeclared release asset.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

The generated agent catalog, CLI reference, schemas, native installers, and setup guide in the release commit are the content intended for that release.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-cohort-includes-site-content`.

## Evidence

Repository checks using contract (per-change).

The committed CI and publication workflows define the exact producer, artifact inventory, and immutable GitHub Release publication path.

## Verification

- [Repository checks in release-cohort-includes-site-content.test.ts](<../../scripts/release-cohort-includes-site-content.test.ts>)

---

[View source](<../../specs/requirements/system/process/release-cohort-includes-site-content.requirement.spec.md#release-cohort-includes-public-site-content>)
