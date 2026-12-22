---
type: requirement-spec
id: cli_publish_archives-satisfy-distribution-contract
verification:
  - name: "Platform checks in archives-satisfy-distribution-contract.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/archive/archives-satisfy-distribution-contract.test.ts
---

# Publication refuses incomplete or unsafe archives

## Statement

Before uploading an extension, publish shall reject an archive that omits a required package file includes a node_modules entry or .env file, or retains a link to excluded content, identify the invalid path, and give removal guidance for unsafe entries.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/archives-satisfy-distribution-contract`.

- [`apps/cli/src/root/publish/command.test.ts`](../../../../apps/cli/src/root/publish/command.test.ts)

- [`apps/cli/src/root/publish/command.ts`](../../../../apps/cli/src/root/publish/command.ts)

## Evidence

Platform checks using example, decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
