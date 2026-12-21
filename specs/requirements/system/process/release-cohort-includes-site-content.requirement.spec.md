---
type: requirement-spec
id: system_process_release-cohort-includes-site-content
verification:
  - name: "Repository checks in release-cohort-includes-site-content.test.ts"
    source: ../../../../scripts/release-cohort-includes-site-content.test.ts
---

# Release cohort includes public site content

## Statement

Each stable release shall publish the three native installers and setup.md guide, the generated agent catalog and CLI reference, and eleven generated JSON Schemas as immutable GitHub Release assets from the exact release commit, in addition to the five native binaries and their binaries-only SHA256SUMS manifest, and shall reject any undeclared release asset.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

The generated agent catalog, CLI reference, schemas, native installers, and setup guide in the release commit are the content intended for that release.

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Dependable change process](../../../axm.system.spec.md#dependable-change-process)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-cohort-includes-site-content`.

## Evidence

Repository checks using contract (per-change).

The committed CI and publication workflows define the exact producer, artifact inventory, and immutable GitHub Release publication path.
