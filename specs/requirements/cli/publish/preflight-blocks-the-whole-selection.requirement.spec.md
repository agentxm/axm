---
type: requirement-spec
id: cli_publish_preflight-blocks-the-whole-selection
verification:
  - name: "Platform checks in preflight-blocks-the-whole-selection.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/preflight/preflight-blocks-the-whole-selection.test.ts
---

# One failed publish preflight blocks the whole selection

## Statement

When any selected extension fails publish preflight, publish shall upload nothing for the selection and shall report every other publishable extension as blocked by preflight, naming the extension that failed.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

The Git comparison AXM performs reports added, deleted, and modified paths accurately relative to HEAD; the source-state scenario substitutes the comparison outcome rather than running Git.

## Supports

- [Unambiguous revisions](../../../jobs/equip.job.spec.md#unambiguous-revisions)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/preflight-blocks-the-whole-selection`.

- [`cli/publish/requires-explicit-acceptance-for-non-head-source`](requires-explicit-acceptance-for-non-head-source.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
