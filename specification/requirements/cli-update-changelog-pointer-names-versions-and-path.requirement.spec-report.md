---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/changelog-pointer-names-versions-and-path.requirement.spec.md#an-applied-update-names-changelog-versions-and-the-file-never-its-text"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An applied update names changelog versions and the file, never its text

## Statement

When an applied update row carries a changelog pointer, the human view shall print one line beneath that row, "CHANGELOG.md has entries for {versions}: {path}" or, with no versions, "CHANGELOG.md has no entries after {previous version}: {path}", and machine output shall carry the same row's optional changelog field with its path and versions under the unchanged plan-result-v4 contract; a row without a pointer, and every preview, shall print nothing new.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

An added optional field leaves plan-result-v4 compatible, as the machine-output help states.

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Privacy and consent](<../goals.md#privacy-and-consent>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/changelog-pointer-names-versions-and-path`.

- [`cli/update/points-to-the-installed-changelog`](<cli-update-points-to-the-installed-changelog.requirement.spec-report.md>)

- [`apps/cli/help/topics/machine-output.md`](<../../apps/cli/help/topics/machine-output.md>)

## Evidence

Memory checks using example (per-change).

The line and the field derive only from the settled artifact; finding the installed file and its entries belongs to the update feature.

## Verification

- [Memory checks in update-points-to-changelog-entries.test.ts](<../../apps/cli/src/update-points-to-changelog-entries.test.ts>)

---

[View source](<../../specs/requirements/cli/update/changelog-pointer-names-versions-and-path.requirement.spec.md#an-applied-update-names-changelog-versions-and-the-file-never-its-text>)
