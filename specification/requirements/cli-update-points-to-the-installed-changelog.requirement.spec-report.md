---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/points-to-the-installed-changelog.requirement.spec.md#an-applied-update-points-to-the-installed-changelogs-entries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An applied update points to the installed changelog's entries

## Statement

After an applied update moves an installed extension of any kind from a known version to a newer one whose package root has a CHANGELOG.md, AXM shall report on that row the file's workspace path and the versions after the previous version, up to and including the new one, that have entries there, in the file's order, an empty list when none does, and never text taken from the file; a preview and a row without a previous version or a root CHANGELOG.md shall report no changelog.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Coding agents read update output, so publisher prose placed there would enter their context; the installed file is already on disk at the reported path.

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Privacy and consent](<../goals.md#privacy-and-consent>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/points-to-the-installed-changelog`.

- [`apps/cli/help/topics/machine-output.md`](<../../apps/cli/help/topics/machine-output.md>)

- [`apps/cli/help/topics/basic-usage.md`](<../../apps/cli/help/topics/basic-usage.md>)

- [`packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.test.ts`](<../../packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.test.ts>)

## Evidence

Platform checks using example (per-change).

Production update, acquisition and settlement services install from a file Registry into a native temporary workspace, and the pointer reads the acquired package's changelog from disk.

## Verification

- [Platform checks in points-to-the-installed-changelog.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/points-to-the-installed-changelog.test.ts>)

---

[View source](<../../specs/requirements/cli/update/points-to-the-installed-changelog.requirement.spec.md#an-applied-update-points-to-the-installed-changelogs-entries>)
