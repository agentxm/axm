---
type: requirement-spec
id: changelog_entries_parse-cost-follows-input-size
quality_attributes: [performance]
verification:
  - name: "Memory checks in parse-cost-follows-input-size.test.ts"
    source: ../../../../packages/core/extension-content/src/changelog/parse-cost-follows-input-size.test.ts
---

# Changelog entries are read in time proportional to the file

## Statement

When reading a package's root CHANGELOG.md, AXM shall take time proportional to the file's length whatever its line lengths, whitespace runs, closing sequences, or number of headings, so that it reads the entries of a 1 MiB changelog within one second.

## Applies to

**Targets:** [Extension Content](../../../../packages/core/extension-content/specs/extension-content.component.spec.md)

A changelog is publisher-authored text that reaches other workspaces through `axm update`, so its shape is chosen by whoever publishes it.

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `changelog/entries/parse-cost-follows-input-size`.

- [`changelog/entries/headings-lead-with-a-version`](headings-lead-with-a-version.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

The evidence times adversarial 1 MiB files against a wall-clock budget rather than measuring growth across sizes; the shapes it samples took minutes to seconds under the quadratic reader this replaced. To close this gap, a benchmark harness can assert growth rates for pure functions on the reference host.
