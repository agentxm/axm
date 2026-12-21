---
type: requirement-spec
id: cli_type-lists-report-local-state
verification:
  - name: "Acceptance platform checks in type-lists-report-local-state.test.ts"
    source: ../../../packages/core/workspace-features/src/inspection/type-lists-report-local-state.test.ts
  - name: "Additional process checks in skills.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/skills.e2e.test.ts
---

# Type inventories report local extension state

## Statement

When listing skills, subagents, rules, hooks, or packs, AXM shall report the selected type’s current local entries with their management classification, installation state, and source observation, including configured entries that are disabled or absent. When show --all is requested, native observations shall distinguish configured consumers from potential readers and report currency only when the native unit has verified ownership and matches the desired content; identical bytes at an unrelated symlink target shall not establish currency.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/type-lists-report-local-state`.

- `apps/cli/src/root/skills/list.test.ts`

- [`cli/list/reports-the-cross-type-inventory`](list/reports-the-cross-type-inventory.requirement.spec.md)

- [`packages/core/workspace-features/src/inspection/type-list/type-lists.ts`](../../../packages/core/workspace-features/src/inspection/type-list/type-lists.ts)

## Evidence

Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
