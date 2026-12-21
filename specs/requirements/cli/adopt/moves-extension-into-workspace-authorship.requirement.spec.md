---
type: requirement-spec
id: cli_adopt_moves-extension-into-workspace-authorship
verification:
  - name: "Platform checks in moves-extension-into-workspace-authorship.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/adopt/moves-extension-into-workspace-authorship.test.ts
---

# Adopt moves an existing extension into workspace authorship

## Statement

When a person adopts an existing AXM extension into an unoccupied authoring location, AXM shall preserve its content in the workspace authoring directory, retain its declared activation (enabling a previously undeclared extension), and remove the acquired copy and its external resolution. AXM shall refuse to move a retained package shared by other accepted components or desired consumers, preserving their content and bindings.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/adopt/moves-extension-into-workspace-authorship`.

- Supersedes `cli/adopt/moves-package-into-workspace-authorship`.

- [`apps/cli/src/root/adopt/command.ts`](../../../../apps/cli/src/root/adopt/command.ts)

## Evidence

Platform checks using example, decision-table (per-change).

Adoption is a decision of the authoring use case over real directories: a temporary project workspace shows the acquired copy gone, the authored copy byte-identical, the declaration rewritten, and the retired lockfile row — none of which a double could stand in for.
