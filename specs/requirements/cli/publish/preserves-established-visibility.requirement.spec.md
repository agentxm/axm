---
type: requirement-spec
id: cli_publish_preserves-established-visibility
verification:
  - name: "Platform checks in preserves-established-visibility.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/visibility/preserves-established-visibility.test.ts
---

# Publishing preserves established extension visibility

## Statement

Publish shall apply an explicit visibility request only when establishing a new extension, preserve existing extension visibility when adding a version or skipping an already published one, and report which visibility was established or preserved.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/preserves-established-visibility`.

- [`apps/cli/src/root/publish/command.test.ts`](../../../../apps/cli/src/root/publish/command.test.ts)

- [`apps/cli/src/root/publish/command.ts`](../../../../apps/cli/src/root/publish/command.ts)

## Evidence

Platform checks using example, decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
