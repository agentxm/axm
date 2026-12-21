---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/skills/retains-physical-consumers-with-exact-link-proof.requirement.spec.md#skill-retirement-preserves-remaining-consumers-and-foreign-leaf-links"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Skill retirement preserves remaining consumers and foreign leaf links

## Statement

When reconciling native Skill entries, AXM shall group aliases by physical parent and leaf, retain enabled entries required by any remaining primary or additional-path consumer or shared-location policy, and recognize storage link ownership only from the immediate link to that Skill's canonical source without following a foreign leaf chain. Native directories without bounded copy receipts remain unowned even when SKILL.md contains an AXM marker.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/skills/retains-physical-consumers-with-exact-link-proof`.

## Evidence

Platform checks using example (per-change).

Production consumer observation resolves real native projection entries and their physical ownership in temporary directories; native runtime availability remains unverified.

## Verification

- [Platform checks in native-skill-consumers.test.ts](<../../packages/core/workspace-kernel/src/projection/native-skill-consumers.test.ts>)

---

[View source](<../../specs/requirements/workspace/skills/retains-physical-consumers-with-exact-link-proof.requirement.spec.md#skill-retirement-preserves-remaining-consumers-and-foreign-leaf-links>)
