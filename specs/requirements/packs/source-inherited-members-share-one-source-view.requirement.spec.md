---
type: requirement-spec
id: packs_source-inherited-members-share-one-source-view
verification:
  - name: "Process checks in packs-inherit-members-from-one-source-view.test.ts"
    source: ../../../packages/core/workspace-kernel/src/resolution/packs-inherit-members-from-one-source-view.test.ts
---

# Git and path Packs inherit members from one source view

## Statement

A Git or path Pack shall resolve sourceless members by declared identity from the same source view as the Pack, shall refuse ambiguous identities, and shall record the Pack's immutable resolution and member identities in accepted lock authority.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `packs/source-inherited-members-share-one-source-view`.

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](../extension-discovery/all-manifest-kinds-from-git-and-path.requirement.spec.md)

## Evidence

Process checks using example, invariant (per-change).

The Git example clones one committed fixture through the production provider and compares the accepted commit on the Pack with its captured member candidate; the path example expands that captured source view without reacquisition.
