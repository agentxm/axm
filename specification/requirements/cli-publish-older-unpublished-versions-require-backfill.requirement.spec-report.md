---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/older-unpublished-versions-require-backfill.requirement.spec.md#older-unpublished-versions-require-explicit-backfill"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Older unpublished versions require explicit backfill

## Statement

Publish shall reject an unpublished version below the highest published semantic version unless backfill is explicitly requested, and the refusal shall offer a version bump or intentional backfill, and backfill shall permit only an unpublished version without authorizing replacement of an existing release.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/older-unpublished-versions-require-backfill`.

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

- [`apps/cli/src/root/publish/command.test.ts`](<../../apps/cli/src/root/publish/command.test.ts>)

## Evidence

Platform checks using example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in older-unpublished-versions-require-backfill.test.ts](<../../packages/core/workspace-features/src/publishing/preflight/older-unpublished-versions-require-backfill.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/older-unpublished-versions-require-backfill.requirement.spec.md#older-unpublished-versions-require-explicit-backfill>)
