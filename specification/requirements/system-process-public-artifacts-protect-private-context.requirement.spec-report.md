---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/public-artifacts-protect-private-context.requirement.spec.md#repository-authored-content-and-history-reference-no-private-coordination-context"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Repository-authored content and history reference no private coordination context

## Statement

Repository-authored tracked text content and new commit messages in the public AXM repository shall not reference the private work tracker or the private platform repository, so public artifacts carry no private coordination context.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

Installed extension content under agent_extensions/ is published extension content that AXM manages and the Registry governs, not a repository-authored artifact; the obligation and its scan cover repository-authored content only.

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/public-artifacts-protect-private-context`.

## Evidence

Repository checks using contract (per-change).

Only the tracked file set and commit graph reported by git can show whether public artifacts reference private context.

## Verification

- [Repository checks in public-artifacts-protect-private-context.test.ts](<../../scripts/public-artifacts-protect-private-context.test.ts>)

---

[View source](<../../specs/requirements/system/process/public-artifacts-protect-private-context.requirement.spec.md#repository-authored-content-and-history-reference-no-private-coordination-context>)
