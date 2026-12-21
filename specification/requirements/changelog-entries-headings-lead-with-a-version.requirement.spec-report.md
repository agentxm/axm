---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/changelog/entries/headings-lead-with-a-version.requirement.spec.md#changelog-entries-are-the-shallowest-headings-that-lead-with-a-version"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Changelog entries are the shallowest headings that lead with a version

## Statement

When reading a package's root CHANGELOG.md, AXM shall treat as entries exactly the headings outside code, at the shallowest level where any heading leads with a semantic version, whose text is that version, optionally in brackets that may carry an inline link, followed by nothing, an em dash and a date, a parenthesised date, or a hyphen and a date, and shall keep each version exactly as written.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

Keep a Changelog headings such as `## [1.2.0] - 2025-01-02`, release-tool headings such as `## [1.2.0](https://example.com/compare/v1.1.0...v1.2.0) (2025-01-02)`, and plain `## 1.2.0` headings are the forms publishers write.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `changelog/entries/headings-lead-with-a-version`.

- [`apps/cli/help/topics/authoring.md`](<../../apps/cli/help/topics/authoring.md>)

- [`apps/cli/help/topics/publish.md`](<../../apps/cli/help/topics/publish.md>)

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in entry-headings-lead-with-a-version.test.ts](<../../packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.test.ts>)

---

[View source](<../../specs/requirements/changelog/entries/headings-lead-with-a-version.requirement.spec.md#changelog-entries-are-the-shallowest-headings-that-lead-with-a-version>)
