---
type: requirement-spec
id: sources_git_retained-package-paths-roundtrip
verification:
  - name: "Platform checks in retained-package-paths-roundtrip.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/sources/retained-package-paths-roundtrip.test.ts
---

# Generic Git source locators retain selected package paths and revisions

## Statement

AXM shall preserve a selected repository-relative package path and requested revision when serializing and resolving a Git source hosted outside the built-in forge grammars. It shall reject malformed or escaping package selectors before acquisition.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `sources/git/retained-package-paths-roundtrip`.

## Evidence

Platform checks using example, decision-table (per-change).

The public source parser and printer determine the identity passed to acquisition.
