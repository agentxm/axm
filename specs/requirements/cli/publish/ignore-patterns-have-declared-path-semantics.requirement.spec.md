---
type: requirement-spec
id: cli_publish_ignore-patterns-have-declared-path-semantics
verification:
  - name: "Platform checks in ignore-patterns-have-declared-path-semantics.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/archive/ignore-patterns-have-declared-path-semantics.test.ts
---

# Publication selects files with Git patterns and explicit ordered overrides

## Statement

Publish shall apply case-sensitive repository-root, ancestor, and nested .gitignore patterns to all package paths by default, use an explicit ordered include allowlist instead when supplied, apply ordered Git-style exclude rules afterward, automatically retain the type manifest unless explicitly excluded, and always omit Git administration data.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/ignore-patterns-have-declared-path-semantics`.

- [`apps/cli/help/topics/publish.md`](../../../../apps/cli/help/topics/publish.md)

## Evidence

Platform checks using decision-table, example (per-change).

Real inherited .gitignore files establish source-root coordinates and directory kinds.
