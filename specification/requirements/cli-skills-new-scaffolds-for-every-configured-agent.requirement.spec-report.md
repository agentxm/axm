---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/skills/new/scaffolds-for-every-configured-agent.requirement.spec.md#a-new-skill-is-scaffolded-for-the-shared-skill-policy-location-and-every-configured-agent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A new skill is scaffolded for the shared Skill policy location and every configured agent

## Statement

When a skill is created, AXM shall create its manifest, content, and enabled settings entry together, shall materialize it for the shared Skill policy location and every configured agent that can represent it, and shall report the same physical native units, aliases, configured consumers, and shared policy in preview and apply.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Claude Code and Cursor declare distinct native project skill directories, so two agent locations observe two configured agents beside the shared Skill policy location.

## Supports

- [Less repeated explanation](<../jobs/make-an-agent-capable-of-applying-my-expertise.job.spec-report.md#less-repeated-explanation>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/new/scaffolds-for-every-configured-agent`.

- [`packages/core/workspace-features/src/authoring/create/create-extension.ts`](<../../packages/core/workspace-features/src/authoring/create/create-extension.ts>)

- `apps/cli-e2e/src/cli-commands/skills/new/command.e2e.ts`

## Evidence

Platform checks using example (per-change).

Creation is decided and executed inside extension-authoring over the workspace-state services; a real project directory observes the files an author would see without running the built CLI.

## Verification

- [Platform checks in scaffolds-for-every-configured-agent.test.ts](<../../packages/core/workspace-features/src/authoring/create/skills/scaffolds-for-every-configured-agent.test.ts>)

## Related specifications

**Feature**

- [Prepare a skill](<../features/prepare-a-skill.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/skills/new/scaffolds-for-every-configured-agent.requirement.spec.md#a-new-skill-is-scaffolded-for-the-shared-skill-policy-location-and-every-configured-agent>)
