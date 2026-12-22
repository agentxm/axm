---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/subagents/new/scaffolds-for-every-configured-agent.requirement.spec.md#a-new-subagent-is-scaffolded-and-rendered-for-every-configured-agent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A new subagent is scaffolded and rendered for every configured agent

## Statement

When a subagent is created, AXM shall create its manifest, portable instructions, and enabled settings entry together, shall render it for every configured agent that can represent it, and shall report the same package and declaration targets in preview and apply. If configured agents exist and none can materialize the subagent, creation shall refuse before changing workspace state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Claude Code and Cursor both render project-scope subagents into distinct directories, so two rendered files observe two configured agents.

Creation reports authored package content, its declaration, and each compiled native file in both preview and apply.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/subagents/new/scaffolds-for-every-configured-agent`.

- [`packages/core/workspace-features/src/authoring/create/create-extension.ts`](<../../packages/core/workspace-features/src/authoring/create/create-extension.ts>)

- [`cli/skills/new/scaffolds-for-every-configured-agent`](<cli-skills-new-scaffolds-for-every-configured-agent.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Creation is decided and executed inside extension-authoring over the workspace-state services; a real project directory observes the renderings an author would see without running the built CLI.

## Verification

- [Platform checks in scaffolds-for-every-configured-agent.test.ts](<../../packages/core/workspace-features/src/authoring/create/subagents/scaffolds-for-every-configured-agent.test.ts>)

---

[View source](<../../specs/requirements/cli/subagents/new/scaffolds-for-every-configured-agent.requirement.spec.md#a-new-subagent-is-scaffolded-and-rendered-for-every-configured-agent>)
