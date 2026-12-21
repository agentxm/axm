---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/reports-lifecycle-refusal-reason.requirement.spec.md#publication-reports-the-registrys-lifecycle-refusal"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication reports the Registry's lifecycle refusal

## Statement

When the Registry refuses an admitted publication because the extension is deleting, held, or archived, AXM shall report that exact lifecycle reason for the failed candidate rather than classify the refusal as an integrity conflict.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/reports-lifecycle-refusal-reason`.

- [`packages/core/workspace-features/src/publishing/publish/use-case.ts`](<../../packages/core/workspace-features/src/publishing/publish/use-case.ts>)

## Evidence

Platform checks using example, contract (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in reports-lifecycle-refusal-reason.test.ts](<../../packages/core/workspace-features/src/publishing/upload/reports-lifecycle-refusal-reason.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/reports-lifecycle-refusal-reason.requirement.spec.md#publication-reports-the-registrys-lifecycle-refusal>)
