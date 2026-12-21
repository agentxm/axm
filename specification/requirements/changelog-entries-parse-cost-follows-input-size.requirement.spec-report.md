---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/changelog/entries/parse-cost-follows-input-size.requirement.spec.md#changelog-entries-are-read-in-time-proportional-to-the-file"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Changelog entries are read in time proportional to the file

## Statement

When reading a package's root CHANGELOG.md, AXM shall take time proportional to the file's length whatever its line lengths, whitespace runs, closing sequences, or number of headings, so that it reads the entries of a 1 MiB changelog within one second.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

A changelog is publisher-authored text that reaches other workspaces through `axm update`, so its shape is chosen by whoever publishes it.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `changelog/entries/parse-cost-follows-input-size`.

- [`changelog/entries/headings-lead-with-a-version`](<changelog-entries-headings-lead-with-a-version.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

The evidence times adversarial 1 MiB files against a wall-clock budget rather than measuring growth across sizes; the shapes it samples took minutes to seconds under the quadratic reader this replaced. To close this gap, a benchmark harness can assert growth rates for pure functions on the reference host.

## Verification

- [Memory checks in parse-cost-follows-input-size.test.ts](<../../packages/core/extension-content/src/changelog/parse-cost-follows-input-size.test.ts>)

## Related specifications

**Quality attribute**

- [Performance](<../quality/performance/performance.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/changelog/entries/parse-cost-follows-input-size.requirement.spec.md#changelog-entries-are-read-in-time-proportional-to-the-file>)
