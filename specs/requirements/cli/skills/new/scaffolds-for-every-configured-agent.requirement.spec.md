---
type: requirement-spec
id: cli_skills_new_scaffolds-for-every-configured-agent
verification:
  - name: "Platform checks in scaffolds-for-every-configured-agent.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/create/skills/scaffolds-for-every-configured-agent.test.ts
---

# A new skill is scaffolded for the shared Skill policy location and every configured agent

## Statement

When a skill is created, AXM shall create its manifest, content, and enabled settings entry together, shall materialize it for the shared Skill policy location and every configured agent that can represent it, and shall report the same physical native units, aliases, configured consumers, and shared policy in preview and apply.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

Claude Code and Cursor declare distinct native project skill directories, so two agent locations observe two configured agents beside the shared Skill policy location.

## Supports

- [Less repeated explanation](../../../../jobs/enable.job.spec.md#less-repeated-explanation)
- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/new/scaffolds-for-every-configured-agent`.

- [`packages/core/workspace-features/src/authoring/create/create-extension.ts`](../../../../../packages/core/workspace-features/src/authoring/create/create-extension.ts)

- `apps/cli-e2e/src/cli-commands/skills/new/command.e2e.ts`

## Evidence

Platform checks using example (per-change).

Creation is decided and executed inside extension-authoring over the workspace-state services; a real project directory observes the files an author would see without running the built CLI.
