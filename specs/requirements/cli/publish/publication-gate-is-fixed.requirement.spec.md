---
type: requirement-spec
id: cli_publish_publication-gate-is-fixed
verification:
  - name: "Platform checks in publication-gate-is-fixed.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/lint-gate/publication-gate-is-fixed.test.ts
---

# The publication gate is fixed and ignores locally relaxed lint rules

## Statement

When a selected workspace-authored extension violates the fixed publication gate, publish shall block it in preview and apply alike, shall identify the violated publication condition, and shall upload nothing, regardless of any lint rule relaxed in axm.json.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/publication-gate-is-fixed`.

- Supersedes `cli/publish/preview-is-pure-and-gate-is-fixed`.

## Evidence

Platform checks using decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
