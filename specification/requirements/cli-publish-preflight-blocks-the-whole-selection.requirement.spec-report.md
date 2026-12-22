---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/preflight-blocks-the-whole-selection.requirement.spec.md#one-failed-publish-preflight-blocks-the-whole-selection"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# One failed publish preflight blocks the whole selection

## Statement

When any selected extension fails publish preflight, publish shall upload nothing for the selection and shall report every other publishable extension as blocked by preflight, naming the extension that failed.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

The Git comparison AXM performs reports added, deleted, and modified paths accurately relative to HEAD; the source-state scenario substitutes the comparison outcome rather than running Git.

## Supports

- [Unambiguous revisions](<../jobs/share-a-practice-with-another-team.job.spec-report.md#unambiguous-revisions>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/preflight-blocks-the-whole-selection`.

- [`cli/publish/requires-explicit-acceptance-for-non-head-source`](<cli-publish-requires-explicit-acceptance-for-non-head-source.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in preflight-blocks-the-whole-selection.test.ts](<../../packages/core/workspace-features/src/publishing/preflight/preflight-blocks-the-whole-selection.test.ts>)

## Related specifications

**Feature**

- [Publish an authored revision](<../features/publish-an-authored-revision.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/publish/preflight-blocks-the-whole-selection.requirement.spec.md#one-failed-publish-preflight-blocks-the-whole-selection>)
