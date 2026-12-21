---
type: requirement-spec
id: system_process_release-preview-preserves-canonical-candidate
verification:
  - name: "Memory checks in release-preview-version-preserves-candidate.test.ts"
    source: ../../../../scripts/release-preview-version-preserves-candidate.test.ts
---

# Release previews preserve the canonical candidate

## Statement

The explicitly dispatched bootstrap-prerelease mode of the canonical release workflow shall derive a deterministic preview version below the current stable cohort version so bootstrap publication cannot supersede that stable version.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Dependable change process](../../../axm.system.spec.md#dependable-change-process)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-preview-preserves-canonical-candidate`.

- [`system/process/release-publication-preserves-newer-versions`](release-publication-preserves-newer-versions.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
