---
type: requirement-spec
id: cli_invalid-workspace-state-gates-operations
verification:
  - name: "Acceptance platform checks in invalid-workspace-state-gates-operations.test.ts"
    source: ../../../packages/core/workspace-kernel/src/reconciliation/invalid-workspace-state-gates-operations.test.ts
  - name: "Additional process checks in skills.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/skills.e2e.test.ts
  - name: "Additional process checks in workspace-lockfile-rejections.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts
  - name: "Additional process checks in workspace-settings-validity.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/workspace-settings-validity.e2e.test.ts
---

# Invalid workspace settings or lockfiles block workspace operations

## Statement

When a present project or user settings file, or a present workspace lockfile in the selected scope, is malformed, schema-invalid, unreadable, or of an unsupported version, operations that read or change workspace state, including diagnosis and preview, shall stop before workspace work begins with an error naming the file, the observed fault, and a non-destructive recovery route, classified as a validation error when the content is wrong or of an unsupported version and as an unavailable error when the file cannot be read, and shall change no workspace state.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/invalid-workspace-state-gates-operations`.

- [`apps/cli/src/root/invalid-workspace-state-gates-operations.test.ts`](../../../apps/cli/src/root/invalid-workspace-state-gates-operations.test.ts)
- Supersedes `cli/settings-validity-gates-operations`.

- Supersedes `cli/workspace-lockfile-rejections-name-state-and-recovery`.
- Supersedes `cli/lockfile-version-errors-expose-structured-problem`.

## Evidence

Proves at the real process boundary what the in-memory harness cannot: the shipped command wiring routes sampled settings-writing command families through the settings gate without changing workspace or user state, machine stdout stays a valid document separated from stderr diagnostics, and exit codes are nonzero.

Proves the shipped command wiring emits exit 9 and one structured error document, refuses a newer axm.lock with upgrade guidance without changing project bytes, and preserves typed tool values through an install while rejecting an unrepresentable value without overwriting prior bytes.

Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.

Platform checks using decision-table, example (per-change).

The gate is the construction of the workspace records themselves: every operation reads them first, so the typed refusal and the untouched files on disk are the decisive evidence.
