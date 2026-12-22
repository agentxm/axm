---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/warns-when-the-changelog-misses-the-version.requirement.spec.md#publish-warns-when-the-extensions-changelog-does-not-cover-the-version"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publish warns when the extension's changelog does not cover the version

## Statement

When an authored extension being uploaded has a root CHANGELOG.md on disk, publish shall report, under both preview and apply, exactly one non-blocking archive warning when the planned archive leaves the file out, naming the next step for the rule that left it out, or the file has no entry for the manifest version, suggesting a heading at the file's own entry level, and shall report none for a --path publish, an already published version, or an extension without a root CHANGELOG.md.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

No lint rule reports a lagging changelog, so installing a third-party extension whose changelog lags its version produces no finding.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/warns-when-the-changelog-misses-the-version`.

- [`apps/cli/help/topics/publish.md`](<../../apps/cli/help/topics/publish.md>)

- [`apps/cli/help/topics/authoring.md`](<../../apps/cli/help/topics/authoring.md>)

- [`packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.test.ts`](<../../packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.test.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; a file:// Registry stands in for the remote one.

## Verification

- [Platform checks in warns-when-the-changelog-misses-the-version.test.ts](<../../packages/core/workspace-features/src/publishing/publish/warns-when-the-changelog-misses-the-version.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/warns-when-the-changelog-misses-the-version.requirement.spec.md#publish-warns-when-the-extensions-changelog-does-not-cover-the-version>)
