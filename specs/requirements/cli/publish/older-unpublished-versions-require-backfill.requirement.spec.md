---
type: requirement-spec
id: cli_publish_older-unpublished-versions-require-backfill
verification:
  - name: "Platform checks in older-unpublished-versions-require-backfill.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/preflight/older-unpublished-versions-require-backfill.test.ts
---

# Older unpublished versions require explicit backfill

## Statement

Publish shall reject an unpublished version below the highest published semantic version unless backfill is explicitly requested, and the refusal shall offer a version bump or intentional backfill, and backfill shall permit only an unpublished version without authorizing replacement of an existing release.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/older-unpublished-versions-require-backfill`.

- [`apps/cli/src/root/publish/command.ts`](../../../../apps/cli/src/root/publish/command.ts)

- [`apps/cli/src/root/publish/command.test.ts`](../../../../apps/cli/src/root/publish/command.test.ts)

## Evidence

Platform checks using example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
