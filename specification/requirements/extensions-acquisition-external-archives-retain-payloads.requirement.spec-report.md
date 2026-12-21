---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extensions/acquisition/external-archives-retain-payloads.requirement.spec.md#external-archives-retain-package-bytes-modes-and-contained-links"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# External archives retain package bytes, modes, and contained links

## Statement

AXM shall acquire ZIP, tar, and gzip-compressed tar payloads without rewriting content or executable modes, retain contained relative symbolic links, hold an operation extraction slot while extracting, refuse unsafe archive paths, ambiguous members, non-directory ancestors, escaping links, unsupported special entries, undecodable content, content that differs from its declared sizes, and content exceeding bounded acquisition limits, and leave the staging directory unwritten when refusing content or cancelled during decoding.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extensions/acquisition/external-archives-retain-payloads`.

## Evidence

Platform checks using example, decision-table (per-change).

Real staging directories expose archive modes and link behavior.

## Verification

- [Platform checks in external-archives-retain-payloads.test.ts](<../../packages/core/workspace-kernel/src/acquisition/external-archives-retain-payloads.test.ts>)

---

[View source](<../../specs/requirements/extensions/acquisition/external-archives-retain-payloads.requirement.spec.md#external-archives-retain-package-bytes-modes-and-contained-links>)
