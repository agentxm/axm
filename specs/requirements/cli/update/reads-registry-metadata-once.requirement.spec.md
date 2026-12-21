---
type: requirement-spec
id: cli_update_reads-registry-metadata-once
quality_attributes: [performance]
verification:
  - name: "Platform checks in reads-registry-metadata-once.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/reads-registry-metadata-once.test.ts
---

# Update reads each Registry identity's selection metadata once

## Statement

While planning an update, AXM shall read each identity's Registry metadata for selection once, including an identity that a direct declaration and a Pack both select and when a changed Pack membership makes AXM probe the workspace filesystem before it plans instruction projections.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

Registry metadata describes the Registry, so the probe AXM writes and removes in the workspace to learn whether it can project instructions through symbolic links cannot change it; any other write still ends the metadata an operation holds.

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/reads-registry-metadata-once`.

- [`cli/update/settles-current-entries-before-apply`](settles-current-entries-before-apply.requirement.spec.md)

- [`cli/update/no-op-work-is-bounded`](no-op-work-is-bounded.requirement.spec.md)

- [`workspace/recheck-registry-exposure`](../../workspace/recheck-registry-exposure.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production planning, acquisition and settlement services run over a native temporary workspace installed from a file Registry; a recording filesystem beneath every service counts the reads of each published identity's metadata document, which a file Registry serves in place of a metadata request, and observes the probe AXM writes in the workspace.

A file Registry answers one identity per read and admits exact content by reading the same document, so the evidence counts reads per identity, where a second read of an instruction contributor is the exact admission that workspace/recheck-registry-exposure governs, and does not observe how an HTTP Registry groups identities into requests. To close this gap, an owner-local HTTP Registry fixture records the metadata requests of a planned update.
