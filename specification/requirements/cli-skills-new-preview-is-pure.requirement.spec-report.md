---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/skills/new/preview-is-pure.requirement.spec.md#skill-creation-preview-describes-the-scaffold-without-creating-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Skill creation preview describes the scaffold without creating any state

## Statement

When skill creation is previewed for an owner the workspace authors, it shall report the manifest, content, settings entry, and agent locations it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or agent projections; a previewed creation the workspace refuses shall likewise change nothing. An existing native entry without creation authority shall be refused before reporting readiness.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Less repeated explanation](<../jobs/make-an-agent-capable-of-applying-my-expertise.job.spec-report.md#less-repeated-explanation>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/skills/new/preview-is-pure`.

- [`cli/skills/new/scaffolds-for-every-configured-agent`](<cli-skills-new-scaffolds-for-every-configured-agent.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/create/skills/preview-is-pure.test.ts>)

## Related specifications

**Feature**

- [Prepare a skill](<../features/prepare-a-skill.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/skills/new/preview-is-pure.requirement.spec.md#skill-creation-preview-describes-the-scaffold-without-creating-any-state>)
