---
type: requirement-spec
id: cli_publish_prepared-distribution-is-revalidated
verification:
  - name: "Platform checks in prepared-distribution-is-revalidated.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/source-state/prepared-distribution-is-revalidated.test.ts
---

# Prepared publication refuses changed bytes or file-selection policy

## Statement

Before the first upload, even within an enclosing observation phase, publish shall rediscover its effective file-selection inputs and rebuild the selected distribution, refuse changed source bytes or policy with no upload, and publish the exact prepared archive when both remain unchanged.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Unambiguous revisions](../../../jobs/equip.job.spec.md#unambiguous-revisions)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/prepared-distribution-is-revalidated`.

## Evidence

Platform checks using decision-table, example (per-change).

Real filesystem edits distinguish policy rediscovery from rereading only previously observed files.
