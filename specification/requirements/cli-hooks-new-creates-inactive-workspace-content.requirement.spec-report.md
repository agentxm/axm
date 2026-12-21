---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/new/creates-inactive-workspace-content.requirement.spec.md#creating-a-hook-records-editable-workspace-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creating a hook records editable workspace content

## Statement

When a person creates a hook, AXM shall create its manifest and a runnable starter entrypoint for the requested runtime in the workspace authoring directory, bind it to the requested native protocol and event with its explicit matcher, register it as inactive workspace-authored content with applicable and nonapplicable fixtures, and leave native agent configurations unchanged.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/new/creates-inactive-workspace-content`.

- [`packages/core/workspace-features/src/authoring/create/scaffolds/hook.ts`](<../../packages/core/workspace-features/src/authoring/create/scaffolds/hook.ts>)
- Supersedes `cli/hooks/new/creates-enabled-workspace-content`.

## Evidence

Platform checks using example, decision-table (per-change).

The manifest, the entrypoint, the declaration, and the agent hook configuration are all written by the creation use case over the workspace-state services; a real project directory observes each one.

## Verification

- [Platform checks in creates-inactive-workspace-content.test.ts](<../../packages/core/workspace-features/src/authoring/create/hooks/creates-inactive-workspace-content.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/new/creates-inactive-workspace-content.requirement.spec.md#creating-a-hook-records-editable-workspace-content>)
