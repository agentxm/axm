---
type: requirement-spec
id: cli_publish_requires-established-authorship
verification:
  - name: "Platform checks in requires-established-authorship.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/selection/requires-established-authorship.test.ts
---

# Configured publication refuses extensions the workspace does not author

## Statement

When selecting from workspace configuration, publish shall distribute only extensions the workspace authors: an explicitly selected acquired extension shall fail with a conflict that suggests adopting it and upload nothing, while bulk publication shall report acquired entries as not authored and may publish eligible authored entries without uploading acquired entries.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Unambiguous revisions](../../../jobs/equip.job.spec.md#unambiguous-revisions)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/requires-established-authorship`.

## Evidence

Platform checks using decision-table, example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
