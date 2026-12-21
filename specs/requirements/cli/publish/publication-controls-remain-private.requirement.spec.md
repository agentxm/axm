---
type: requirement-spec
id: cli_publish_publication-controls-remain-private
verification:
  - name: "Platform checks in publication-controls-remain-private.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/archive/publication-controls-remain-private.test.ts
---

# Publication consumes selection controls without distributing them

## Statement

Every publication route shall require a regular-file distribution manifest, omit publish.include and publish.exclude from it, remove an emptied publish object, preserve other metadata and source files, omit every .gitignore entry including case variants despite explicit inclusion with local omission diagnostics, and keep selection rules out of Registry request metadata while reporting sizes and integrity of the resulting archive.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

Arbitrary content references and public source repositories are outside this selection-control boundary.

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/publication-controls-remain-private`.

## Evidence

Platform checks using example, decision-table (per-change).

Actual filesystem sources and uploaded ZIP bytes establish the distribution boundary; recorded HTTP requests establish outgoing metadata but do not prove remote Registry storage behavior.
