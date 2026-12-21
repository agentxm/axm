---
type: requirement-spec
id: cli_publish_reports-lifecycle-refusal-reason
verification:
  - name: "Platform checks in reports-lifecycle-refusal-reason.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/upload/reports-lifecycle-refusal-reason.test.ts
---

# Publication reports the Registry's lifecycle refusal

## Statement

When the Registry refuses an admitted publication because the extension is deleting, held, or archived, AXM shall report that exact lifecycle reason for the failed candidate rather than classify the refusal as an integrity conflict.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/reports-lifecycle-refusal-reason`.

- [`packages/core/workspace-features/src/publishing/publish/use-case.ts`](../../../../packages/core/workspace-features/src/publishing/publish/use-case.ts)

## Evidence

Platform checks using example, contract (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
