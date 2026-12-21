---
type: requirement-spec
id: extension-discovery_all-manifest-kinds-from-git-and-path
verification:
  - name: "Process checks in discovers-all-manifest-kinds-from-git-and-path.test.ts"
    source: ../../../packages/core/workspace-kernel/src/sources/discovers-all-manifest-kinds-from-git-and-path.test.ts
---

# Git and path discovery recognize every extension manifest

## Statement

Git and path source discovery shall find every extension type defined by the manifest policy, including distinct native manifests co-located at one complete package root, shall keep portable SKILL.md as the only manifest-free convention, shall omit workspace entries whose distribution intent is false, and shall refuse duplicate declared identities.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-discovery/all-manifest-kinds-from-git-and-path`.

- [`extension-installability/source-family-policy-is-total`](../extension-installability/source-family-policy-is-total.requirement.spec.md)

## Evidence

Process checks using decision-table, example (per-change).

The Git case clones a real committed repository through the production acquisition boundary, with and without inherited editor and pager settings, while the path case reads the same fixture directly; all then use the shared manifest finder.
