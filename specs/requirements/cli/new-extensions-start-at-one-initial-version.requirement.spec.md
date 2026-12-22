---
type: requirement-spec
id: cli_new-extensions-start-at-one-initial-version
verification:
  - name: "Platform checks in new-extensions-start-at-one-initial-version.test.ts"
    source: ../../../packages/core/workspace-features/src/authoring/new-extensions-start-at-one-initial-version.test.ts
---

# New extensions start at one initial version

## Statement

When a person creates, forks, or imports an extension, AXM shall give the new workspace extension version 0.1.0 regardless of its extension type.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

The fork and native-import examples of their own specifications observe the same version for forked and imported extensions.

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/new-extensions-start-at-one-initial-version`.

- Supersedes `cli/new-packages-start-at-one-initial-version`.

- [`packages/core/workspace-features/src/authoring/initial-version.ts`](../../../packages/core/workspace-features/src/authoring/initial-version.ts)

- [`apps/cli/help/topics/authoring.md`](../../../apps/cli/help/topics/authoring.md)

## Evidence

Platform checks using example, decision-table (per-change).

The initial version is the value the authoring feature writes into the new extension's manifest, so a real project directory shows it for every extension type a person can create.
