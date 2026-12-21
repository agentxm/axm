---
type: requirement-spec
id: cli_update_changelog-pointer-names-versions-and-path
verification:
  - name: "Memory checks in update-points-to-changelog-entries.test.ts"
    source: ../../../../apps/cli/src/update-points-to-changelog-entries.test.ts
---

# An applied update names changelog versions and the file, never its text

## Statement

When an applied update row carries a changelog pointer, the human view shall print one line beneath that row, "CHANGELOG.md has entries for {versions}: {path}" or, with no versions, "CHANGELOG.md has no entries after {previous version}: {path}", and machine output shall carry the same row's optional changelog field with its path and versions under the unchanged plan-result-v4 contract; a row without a pointer, and every preview, shall print nothing new.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

An added optional field leaves plan-result-v4 compatible, as the machine-output help states.

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Privacy and consent](../../../axm.system.spec.md#privacy-and-consent)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/changelog-pointer-names-versions-and-path`.

- [`cli/update/points-to-the-installed-changelog`](points-to-the-installed-changelog.requirement.spec.md)

- [`apps/cli/help/topics/machine-output.md`](../../../../apps/cli/help/topics/machine-output.md)

## Evidence

Memory checks using example (per-change).

The line and the field derive only from the settled artifact; finding the installed file and its entries belongs to the update feature.
