---
type: requirement-spec
id: cli_inventories-can-run-before-setup
verification:
  - name: "Acceptance platform checks in inventories-can-run-before-setup.test.ts"
    source: ../../../packages/core/workspace-features/src/inspection/inventories-can-run-before-setup.test.ts
  - name: "Additional process checks in skills.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/skills.e2e.test.ts
---

# Local inventories can run before setup

## Statement

When listing local extensions before workspace setup, AXM shall report detected entries or an empty inventory without requiring or creating workspace settings and resolution state.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/inventories-can-run-before-setup`.

- `apps/cli/src/root/skills/list.test.ts`

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](../../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts)

- [`packages/core/workspace-features/src/inspection/type-list/type-lists.ts`](../../../packages/core/workspace-features/src/inspection/type-list/type-lists.ts)

## Evidence

Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
