---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/skills/physical-locations-include-shared-policy.requirement.spec.md#skills-publish-once-per-physical-location-including-the-shared-location"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Skills publish once per physical location including the shared location

## Statement

AXM shall include the shared .agents/skills location for enabled Skills independently of configured agents, group directory aliases that address the same physical location into one write with all configured consumers, and preserve separate entries whose distinct parents merely contain links to the same source.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/skills/physical-locations-include-shared-policy`.

## Evidence

Platform checks using example (per-change).

Production Skill materialization reads native source trees and observes containment, copied content and physical paths in temporary directories.

## Verification

- [Platform checks in skill-locations.test.ts](<../../packages/core/workspace-kernel/src/materialization/skill-locations.test.ts>)

---

[View source](<../../specs/requirements/workspace/skills/physical-locations-include-shared-policy.requirement.spec.md#skills-publish-once-per-physical-location-including-the-shared-location>)
