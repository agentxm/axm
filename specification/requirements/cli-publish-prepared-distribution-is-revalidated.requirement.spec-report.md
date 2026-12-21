---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/prepared-distribution-is-revalidated.requirement.spec.md#prepared-publication-refuses-changed-bytes-or-file-selection-policy"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Prepared publication refuses changed bytes or file-selection policy

## Statement

Before the first upload, even within an enclosing observation phase, publish shall rediscover its effective file-selection inputs and rebuild the selected distribution, refuse changed source bytes or policy with no upload, and publish the exact prepared archive when both remain unchanged.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Unambiguous revisions](<../jobs/share-a-practice-with-another-team.job.spec-report.md#unambiguous-revisions>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/prepared-distribution-is-revalidated`.

## Evidence

Platform checks using decision-table, example (per-change).

Real filesystem edits distinguish policy rediscovery from rereading only previously observed files.

## Verification

- [Platform checks in prepared-distribution-is-revalidated.test.ts](<../../packages/core/workspace-features/src/publishing/source-state/prepared-distribution-is-revalidated.test.ts>)

## Related specifications

**Feature**

- [Publish an authored revision](<../features/publish-an-authored-revision.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/publish/prepared-distribution-is-revalidated.requirement.spec.md#prepared-publication-refuses-changed-bytes-or-file-selection-policy>)
