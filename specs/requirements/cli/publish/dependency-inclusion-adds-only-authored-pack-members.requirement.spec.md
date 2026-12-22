---
type: requirement-spec
id: cli_publish_dependency-inclusion-adds-only-authored-pack-members
verification:
  - name: "Platform checks in dependency-inclusion-adds-only-authored-pack-members.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/selection/dependency-inclusion-adds-only-authored-pack-members.test.ts
---

# Pack dependency inclusion adds only workspace-authored members

## Statement

For a selected pack, publish shall add its workspace-authored dependencies only when dependency inclusion is explicitly requested, retain external dependencies as Registry references, and leave unrelated authored extensions outside the selection.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/dependency-inclusion-adds-only-authored-pack-members`.

- [`apps/cli/help/topics/publish.md`](../../../../apps/cli/help/topics/publish.md)

- [`apps/cli/src/root/publish/command.ts`](../../../../apps/cli/src/root/publish/command.ts)

## Evidence

Platform checks using decision-table, example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
