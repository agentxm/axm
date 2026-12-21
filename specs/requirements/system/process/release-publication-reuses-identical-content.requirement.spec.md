---
type: requirement-spec
id: system_process_release-publication-reuses-identical-content
verification:
  - name: "Repository checks in release-publication-reuses-identical-content.test.ts"
    source: ../../../../scripts/release-publication-reuses-identical-content.test.ts
---

# Release reruns reuse only identical published content

## Statement

A rerun of one release coordinate shall verify and reuse identical published content, publish missing outputs and reject conflicting bytes or failed existence queries without overwriting published outputs.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Dependable change process](../../../axm.system.spec.md#dependable-change-process)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-publication-reuses-identical-content`.

## Evidence

Repository checks using contract (per-change).

Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.

**test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-github-release-api.test.ts, scripts/release-homebrew.test.ts)**. Exercises absent and identical outputs, integrity conflicts, failed existence reads, and partial publication reruns.
