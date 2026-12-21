---
type: requirement-spec
id: skills_acquisition_external-skills-keep-source-boundaries
verification:
  - name: "Platform checks in external-skills-keep-source-boundaries.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/sources/external-skills-keep-source-boundaries.test.ts
---

# External skill discovery preserves source selection and payload boundaries

## Statement

When discovering external skills, AXM shall recognize conventional and nested skill directories regardless of descriptive frontmatter, distinguish same-name candidates by source path, honor exact source-path selection, and stop discovery at each skill payload boundary.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `skills/acquisition/external-skills-keep-source-boundaries`.

## Evidence

Platform checks using example, decision-table (per-change).

Real directory trees establish conventional discovery, exact path selection, and stopping at payload boundaries through the public source-discovery entry.
