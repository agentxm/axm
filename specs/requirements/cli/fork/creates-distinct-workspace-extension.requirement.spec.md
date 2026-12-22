---
type: requirement-spec
id: cli_fork_creates-distinct-workspace-extension
verification:
  - name: "Acceptance platform checks in creates-distinct-workspace-extension.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/fork/creates-distinct-workspace-extension.test.ts
  - name: "Additional process checks in workspace-authoring-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts
---

# Fork creates a distinct workspace extension while preserving its source

## Statement

When a person forks one managed AXM extension, AXM shall preserve the source and all payload bytes except the source's root CHANGELOG.md, which the fork leaves out and reports unless the manifest names it as content, while creating a workspace-authored extension of the same type under the requested identity, initially disabled unless activation is requested or already configured.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

Forks made by earlier CLIs keep their source's root CHANGELOG.md, so their version history still describes the source's releases.

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/fork/creates-distinct-workspace-extension`.

- Supersedes `cli/fork/creates-distinct-workspace-package`.

- [`packages/core/workspace-features/src/authoring/fork-extension-directory.test.ts`](../../../../packages/core/workspace-features/src/authoring/fork-extension-directory.test.ts)

- [`apps/cli/src/root/fork/command.ts`](../../../../apps/cli/src/root/fork/command.ts)

## Evidence

Platform checks using example, decision-table (per-change).

Forking is a decision of the authoring use case: it reads a real package from a real directory and publishes a real canonical package, so a temporary project workspace observes every byte the operation copied, rewrote, and left alone.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.
