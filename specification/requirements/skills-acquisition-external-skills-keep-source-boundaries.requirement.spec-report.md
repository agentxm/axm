---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/skills/acquisition/external-skills-keep-source-boundaries.requirement.spec.md#external-skill-discovery-preserves-source-selection-and-payload-boundaries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# External skill discovery preserves source selection and payload boundaries

## Statement

When discovering external skills, AXM shall recognize conventional and nested skill directories regardless of descriptive frontmatter, distinguish same-name candidates by source path, honor exact source-path selection, and stop discovery at each skill payload boundary.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `skills/acquisition/external-skills-keep-source-boundaries`.

## Evidence

Platform checks using example, decision-table (per-change).

Real directory trees establish conventional discovery, exact path selection, and stopping at payload boundaries through the public source-discovery entry.

## Verification

- [Platform checks in external-skills-keep-source-boundaries.test.ts](<../../packages/core/workspace-kernel/src/sources/external-skills-keep-source-boundaries.test.ts>)

---

[View source](<../../specs/requirements/skills/acquisition/external-skills-keep-source-boundaries.requirement.spec.md#external-skill-discovery-preserves-source-selection-and-payload-boundaries>)
