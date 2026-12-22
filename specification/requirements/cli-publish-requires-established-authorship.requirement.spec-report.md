---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/requires-established-authorship.requirement.spec.md#configured-publication-refuses-extensions-the-workspace-does-not-author"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Configured publication refuses extensions the workspace does not author

## Statement

When selecting from workspace configuration, publish shall distribute only extensions the workspace authors: an explicitly selected acquired extension shall fail with a conflict that suggests adopting it and upload nothing, while bulk publication shall report acquired entries as not authored and may publish eligible authored entries without uploading acquired entries.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Unambiguous revisions](<../jobs/share-a-practice-with-another-team.job.spec-report.md#unambiguous-revisions>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/requires-established-authorship`.

## Evidence

Platform checks using decision-table, example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in requires-established-authorship.test.ts](<../../packages/core/workspace-features/src/publishing/selection/requires-established-authorship.test.ts>)

## Related specifications

**Feature**

- [Publish an authored revision](<../features/publish-an-authored-revision.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/publish/requires-established-authorship.requirement.spec.md#configured-publication-refuses-extensions-the-workspace-does-not-author>)
