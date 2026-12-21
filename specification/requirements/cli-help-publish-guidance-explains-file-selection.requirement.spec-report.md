---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/publish-guidance-explains-file-selection.requirement.spec.md#authors-can-decide-which-files-a-release-needs"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Authors can decide which files a release needs

## Statement

AXM authoring help shall lead authors to publication guidance that explains how a consumer workflow and the purpose of a file inform its inclusion in the candidate archive.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/publish-guidance-explains-file-selection`.

## Evidence

Memory checks using example (per-change).

The bundled authoring and publish topics expose the documented decision and the preview command; a reader's file choices require separate observation.

## Verification

- [Memory checks in publish-guidance-explains-file-selection.test.ts](<../../apps/cli/src/root/help/publish-guidance-explains-file-selection.test.ts>)

---

[View source](<../../specs/requirements/cli/help/publish-guidance-explains-file-selection.requirement.spec.md#authors-can-decide-which-files-a-release-needs>)
