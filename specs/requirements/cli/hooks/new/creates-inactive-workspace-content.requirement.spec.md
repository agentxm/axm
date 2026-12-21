---
type: requirement-spec
id: cli_hooks_new_creates-inactive-workspace-content
verification:
  - name: "Platform checks in creates-inactive-workspace-content.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/create/hooks/creates-inactive-workspace-content.test.ts
---

# Creating a hook records editable workspace content

## Statement

When a person creates a hook, AXM shall create its manifest and a runnable starter entrypoint for the requested runtime in the workspace authoring directory, bind it to the requested native protocol and event with its explicit matcher, register it as inactive workspace-authored content with applicable and nonapplicable fixtures, and leave native agent configurations unchanged.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/new/creates-inactive-workspace-content`.

- [`packages/core/workspace-features/src/authoring/create/scaffolds/hook.ts`](../../../../../packages/core/workspace-features/src/authoring/create/scaffolds/hook.ts)
- Supersedes `cli/hooks/new/creates-enabled-workspace-content`.

## Evidence

Platform checks using example, decision-table (per-change).

The manifest, the entrypoint, the declaration, and the agent hook configuration are all written by the creation use case over the workspace-state services; a real project directory observes each one.
