---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/reads-registry-metadata-once.requirement.spec.md#update-reads-each-registry-identitys-selection-metadata-once"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update reads each Registry identity's selection metadata once

## Statement

While planning an update, AXM shall read each identity's Registry metadata for selection once, including an identity that a direct declaration and a Pack both select and when a changed Pack membership makes AXM probe the workspace filesystem before it plans instruction projections.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Registry metadata describes the Registry, so the probe AXM writes and removes in the workspace to learn whether it can project instructions through symbolic links cannot change it; any other write still ends the metadata an operation holds.

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/reads-registry-metadata-once`.

- [`cli/update/settles-current-entries-before-apply`](<cli-update-settles-current-entries-before-apply.requirement.spec-report.md>)

- [`cli/update/no-op-work-is-bounded`](<cli-update-no-op-work-is-bounded.requirement.spec-report.md>)

- [`workspace/recheck-registry-exposure`](<workspace-recheck-registry-exposure.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production planning, acquisition and settlement services run over a native temporary workspace installed from a file Registry; a recording filesystem beneath every service counts the reads of each published identity's metadata document, which a file Registry serves in place of a metadata request, and observes the probe AXM writes in the workspace.

A file Registry answers one identity per read and admits exact content by reading the same document, so the evidence counts reads per identity, where a second read of an instruction contributor is the exact admission that workspace/recheck-registry-exposure governs, and does not observe how an HTTP Registry groups identities into requests. To close this gap, an owner-local HTTP Registry fixture records the metadata requests of a planned update.

## Verification

- [Platform checks in reads-registry-metadata-once.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/reads-registry-metadata-once.test.ts>)

## Related specifications

**Quality attribute**

- [Performance](<../quality/performance/performance.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/update/reads-registry-metadata-once.requirement.spec.md#update-reads-each-registry-identitys-selection-metadata-once>)
