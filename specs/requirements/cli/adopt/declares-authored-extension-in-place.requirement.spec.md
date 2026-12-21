---
type: requirement-spec
id: cli_adopt_declares-authored-extension-in-place
verification:
  - name: "Platform checks in declares-authored-extension-in-place.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/adopt/declares-authored-extension-in-place.test.ts
---

# Adopt declares an undeclared authored extension where it already is

## Statement

When a person adopts an identity whose valid, identity-matching extension already sits at its authoring location and no workspace declaration or installed copy of it exists, AXM shall add an enabled workspace declaration and realize its projections without moving content or writing a lockfile row, shall report that declaration without writing anything in preview, and shall refuse without changes when the name is already declared, the manifest is invalid or names another identity, or an installed copy also exists.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/adopt/declares-authored-extension-in-place`.

- Supersedes `cli/adopt/declares-authored-package-in-place`.

- [`cli/adopt/moves-extension-into-workspace-authorship`](moves-extension-into-workspace-authorship.requirement.spec.md)

- [`apps/cli/src/root/adopt/command.ts`](../../../../apps/cli/src/root/adopt/command.ts)

## Evidence

Platform checks using example, decision-table (per-change).

In-place adoption is a decision of the authoring use case over real directories: a temporary project workspace shows the authored bytes untouched, the declaration added, the lockfile without a row, and the agent projection realized — none of which a double could stand in for.
