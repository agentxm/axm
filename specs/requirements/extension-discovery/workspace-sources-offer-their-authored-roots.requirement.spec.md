---
type: requirement-spec
id: extension-discovery_workspace-sources-offer-their-authored-roots
verification:
  - name: "Platform checks in workspace-sources-offer-their-authored-roots.test.ts"
    source: ../../../packages/core/workspace-kernel/src/sources/workspace-sources-offer-their-authored-roots.test.ts
---

# A workspace source offers what its authored roots hold

## Statement

When a source root carries AXM workspace settings and is not itself a package, discovery shall offer exactly the extensions directly inside the root's authored type directories, each the configured directory or else the default, shall not offer an extension anywhere else beneath that root, and shall refuse the source when its settings place an authored directory where a workspace cannot keep one; for any source root that is not itself a package, discovery shall report the packages beneath the root's install root as held rather than offered, at whatever depth they sit, and shall keep an extension the source also authors as the source's own; a directory named as the source root shall be classified by its own contents, and a root without workspace settings shall keep ordinary repository discovery.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

A source root carries workspace settings when `axm.json` sits directly in it, and keeps the packages it acquired beneath `agent_extensions/` directly in it.

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extension-discovery/workspace-sources-offer-their-authored-roots`.

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](all-manifest-kinds-from-git-and-path.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Production source discovery reads authored packages from native temporary workspace roots and observes their selected paths.

## Open questions

Should a workspace source offer an extension that sits in an authored root but that its settings do not declare, as it does today, or only its declared entries?

Should a workspace beneath the source root, with settings of its own, contribute what it authors to the enclosing source's offer?
