---
type: requirement-spec
id: cli_subagents_import_preserves-native-implementation-authority
verification:
  - name: "Acceptance platform checks in native-implementation-import.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/import/subagents/native-implementation-import.test.ts
  - name: "Additional platform checks in workspace-mutation.windows.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts
---

# Native subagent imports preserve source identity and authored slot ownership

## Statement

Subagent import shall require an explicit source runtime unless native location unambiguously identifies it, refuse contradictory runtime selection, and preserve complete native bytes and native identity. An import into an existing workspace-authored subagent shall fill only an empty runtime slot, preserving version, core, other implementations, and activation unless --enable is requested. It shall refuse acquired or undeclared existing targets, occupied slots, sources or targets changed after preparation, and enabled imports with configured agents but no compatible target, without changing workspace state. Disabled imports shall remain available without a compatible configured target.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/subagents/import/preserves-native-implementation-authority`.

- [`cli/native-imports-preserve-content-and-source`](../../native-imports-preserve-content-and-source.requirement.spec.md)

## Evidence

Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.

Platform checks using example, decision-table (per-change).

Real temporary source and workspace files observe byte preservation, slot ownership, activation and stale preparation refusals through the authoring use case.
