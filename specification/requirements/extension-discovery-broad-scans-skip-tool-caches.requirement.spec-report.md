---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-discovery/broad-scans-skip-tool-caches.requirement.spec.md#broad-source-discovery-skips-tool-caches-without-hiding-explicit-roots"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Broad source discovery skips tool caches without hiding explicit roots

## Statement

When discovering extension packages from a source, AXM shall omit .nx cache trees from broad convention scans and shall still discover a package when its directory is explicitly selected as the source root.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-discovery/broad-scans-skip-tool-caches`.

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](<extension-discovery-all-manifest-kinds-from-git-and-path.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production source discovery traverses native temporary workspace directories; real cache and authored roots distinguish which content is visited.

## Verification

- [Platform checks in broad-discovery-skips-tool-caches.test.ts](<../../packages/core/workspace-kernel/src/sources/broad-discovery-skips-tool-caches.test.ts>)

---

[View source](<../../specs/requirements/extension-discovery/broad-scans-skip-tool-caches.requirement.spec.md#broad-source-discovery-skips-tool-caches-without-hiding-explicit-roots>)
