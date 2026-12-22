---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/reports-git-reason-when-source-assessment-fails.requirement.spec.md#publish-reports-the-git-reason-when-source-state-cannot-be-assessed"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publish reports the Git reason when source state cannot be assessed

## Statement

When publish cannot assess an extension's source state against Git, whether while planning or when revalidating before upload, it shall fail the operation, upload nothing for that extension, and report the extension together with the available Git reason with credentials redacted, rather than treating the extension as outside Git, without HEAD, or matching HEAD.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

The Git comparison reports its failure as a typed Git operation failure whose detail names the operation and Git's reason; every scenario substitutes that failure rather than running Git.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/reports-git-reason-when-source-assessment-fails`.

- [`cli/publish/requires-explicit-acceptance-for-non-head-source`](<cli-publish-requires-explicit-acceptance-for-non-head-source.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in reports-git-reason-when-source-assessment-fails.test.ts](<../../packages/core/workspace-features/src/publishing/source-state/reports-git-reason-when-source-assessment-fails.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/reports-git-reason-when-source-assessment-fails.requirement.spec.md#publish-reports-the-git-reason-when-source-state-cannot-be-assessed>)
