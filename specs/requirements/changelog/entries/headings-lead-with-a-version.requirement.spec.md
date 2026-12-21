---
type: requirement-spec
id: changelog_entries_headings-lead-with-a-version
verification:
  - name: "Memory checks in entry-headings-lead-with-a-version.test.ts"
    source: ../../../../packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.test.ts
---

# Changelog entries are the shallowest headings that lead with a version

## Statement

When reading a package's root CHANGELOG.md, AXM shall treat as entries exactly the headings outside code, at the shallowest level where any heading leads with a semantic version, whose text is that version, optionally in brackets that may carry an inline link, followed by nothing, an em dash and a date, a parenthesised date, or a hyphen and a date, and shall keep each version exactly as written.

## Applies to

**Targets:** [Extension Content](../../../../packages/core/extension-content/specs/extension-content.component.spec.md)

Keep a Changelog headings such as `## [1.2.0] - 2025-01-02`, release-tool headings such as `## [1.2.0](https://example.com/compare/v1.1.0...v1.2.0) (2025-01-02)`, and plain `## 1.2.0` headings are the forms publishers write.

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `changelog/entries/headings-lead-with-a-version`.

- [`apps/cli/help/topics/authoring.md`](../../../../apps/cli/help/topics/authoring.md)

- [`apps/cli/help/topics/publish.md`](../../../../apps/cli/help/topics/publish.md)

## Evidence

Memory checks using decision-table, example (per-change).
