---
type: requirement-spec
id: cli_publish_existing-versions-skip-before-preparation
verification:
  - name: "Platform checks in existing-versions-skip-before-preparation.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/preflight/existing-versions-skip-before-preparation.test.ts
---

# Already published versions are skipped before any preparation

## Statement

For every publish selection, publish shall report a selected version the Registry already has, yanked included, as a successful skip decided by that presence alone, without linting, archiving, validating, reviewing the Git source of, or comparing the content of that version, and shall prepare and upload only the selected versions the Registry lacks, where a preparation failure of any of those blocks every upload while the already published versions remain successful skips.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/existing-versions-skip-before-preparation`.

- [`apps/cli/help/topics/publish.md`](../../../../apps/cli/help/topics/publish.md)

- [`apps/cli/src/root/publish/command.ts`](../../../../apps/cli/src/root/publish/command.ts)

- [`apps/cli/src/root/publish/per-type-command.ts`](../../../../apps/cli/src/root/publish/per-type-command.ts)
- Supersedes `cli/publish/existing-versions-require-explicit-policy`.

## Evidence

Platform checks using decision-table, example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

Every example publishes into a file Registry, whose index is edited directly to stand for a yanked version or an archive built with an older encoding; a remote Registry's own version records are not exercised here. To close this gap, a remote Registry fixture can report yanked versions and recorded integrity, and the rows run against it as well.
