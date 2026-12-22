---
type: requirement-spec
id: cli_fork_refuses-ambiguous-or-conflicting-extensions
verification:
  - name: "Acceptance platform checks in refuses-ambiguous-or-conflicting-extensions.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/fork/refuses-ambiguous-or-conflicting-extensions.test.ts
  - name: "Additional process checks in workspace-authoring-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts
---

# Fork refuses ambiguous sources and incompatible or occupied destinations

## Statement

When a fork cannot identify one source extension of the requested type or its destination already contains content, AXM shall refuse the operation without changing source extensions, destination content, or workspace declarations.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/fork/refuses-ambiguous-or-conflicting-extensions`.

- Supersedes `cli/fork/refuses-ambiguous-or-conflicting-packages`.

- [`packages/core/workspace-features/src/authoring/fork-extension-directory.test.ts`](../../../../packages/core/workspace-features/src/authoring/fork-extension-directory.test.ts)

- [`apps/cli/src/root/fork/command.ts`](../../../../apps/cli/src/root/fork/command.ts)

## Evidence

Platform checks using example, decision-table (per-change).

Each refusal is a decision the fork use case settles before it stages anything, so a real project workspace shows both the typed refusal and that not one byte of the source or the destination moved.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.
