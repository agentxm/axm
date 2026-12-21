---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/instructions/discovery-cost-follows-directory-count.requirement.spec.md#instruction-discovery-reads-each-directory-once-and-probes-only-links"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Instruction discovery reads each directory once and probes only links

## Statement

Instruction discovery shall list each directory it reads once, shall decide from that listing alone which of its entries are files and which are directories, and shall make one further filesystem call only for an entry the listing reports as a link or cannot type.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Platform reach](<../goals.md#platform-reach>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `workspace/instructions/discovery-cost-follows-directory-count`.

## Evidence

Platform checks using example (per-change).

Only a real directory tree reports the entry types, directory links and nested working trees whose filesystem calls this obligation counts.

This evidence observes a host whose listings type every entry and report only real links as links; it does not observe a platform whose listings leave entries untyped or report directories as links, as Windows does for any reparse point. To close this gap, a supported platform whose directory listings leave entries untyped or report directories as links is covered by its own evidence.

## Verification

- [Platform checks in discovery-cost-follows-directory-count.test.ts](<../../packages/core/workspace-kernel/src/projection/instructions/discovery-cost-follows-directory-count.test.ts>)

## Related specifications

**Quality attribute**

- [Performance](<../quality/performance/performance.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/workspace/instructions/discovery-cost-follows-directory-count.requirement.spec.md#instruction-discovery-reads-each-directory-once-and-probes-only-links>)
