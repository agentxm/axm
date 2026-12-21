---
type: requirement-spec
id: system_process_release-workflow-reports-publication-state
verification:
  - name: "Repository checks in release-workflow-reports-publication-state.test.ts"
    source: ../../../../scripts/release-workflow-reports-publication-state.test.ts
---

# Release results distinguish distribution and verification state

## Statement

The canonical release workflow shall report the exact candidate and every publication and verification result, distinguishing completed releases, incomplete attempts and superseded candidates.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Dependable change process](../../../axm.system.spec.md#dependable-change-process)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-workflow-reports-publication-state`.

## Evidence

Repository checks using contract (per-change).

Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.

**test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-homebrew.test.ts)**. Exercises publication boundary outcomes, bounded readback after ambiguous owner responses, and no repeated conditional mutation.
