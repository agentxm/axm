---
type: requirement-spec
id: extension-discovery_broad-scans-skip-tool-caches
verification:
  - name: "Platform checks in broad-discovery-skips-tool-caches.test.ts"
    source: ../../../packages/core/workspace-kernel/src/sources/broad-discovery-skips-tool-caches.test.ts
---

# Broad source discovery skips tool caches without hiding explicit roots

## Statement

When discovering extension packages from a source, AXM shall omit .nx cache trees from broad convention scans and shall still discover a package when its directory is explicitly selected as the source root.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-discovery/broad-scans-skip-tool-caches`.

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](all-manifest-kinds-from-git-and-path.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production source discovery traverses native temporary workspace directories; real cache and authored roots distinguish which content is visited.
