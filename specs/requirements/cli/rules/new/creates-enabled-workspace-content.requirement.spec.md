---
type: requirement-spec
id: cli_rules_new_creates-enabled-workspace-content
verification:
  - name: "Acceptance platform checks in creates-enabled-workspace-content.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/create/instructions/creates-enabled-workspace-content.test.ts
  - name: "Additional process checks in workspace-authoring-observations.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts
---

# Creating a rule records editable workspace content

## Statement

When a person creates a rule, AXM shall create its manifest and starter body in the workspace authoring directory, carry the requested title into both, register it as enabled workspace-authored content, and project it into the shared instruction surface agents read.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/rules/new/creates-enabled-workspace-content`.

- [`packages/core/workspace-features/src/authoring/create/scaffolds/rule.ts`](../../../../../packages/core/workspace-features/src/authoring/create/scaffolds/rule.ts)

## Evidence

Platform checks using example (per-change).

The manifest, the body, the declaration, and the instruction projection are all written by the creation use case over the workspace-state services; a real project directory observes each one.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.
