---
type: requirement-spec
id: workspace_skills_physical-locations-include-shared-policy
verification:
  - name: "Platform checks in skill-locations.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/materialization/skill-locations.test.ts
---

# Skills publish once per physical location including the shared location

## Statement

AXM shall include the shared .agents/skills location for enabled Skills independently of configured agents, group directory aliases that address the same physical location into one write with all configured consumers, and preserve separate entries whose distinct parents merely contain links to the same source.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/skills/physical-locations-include-shared-policy`.

## Evidence

Platform checks using example (per-change).

Production Skill materialization reads native source trees and observes containment, copied content and physical paths in temporary directories.
