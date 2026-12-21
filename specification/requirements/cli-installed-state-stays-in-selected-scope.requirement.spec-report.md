---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/installed-state-stays-in-selected-scope.requirement.spec.md#installed-extensions-coding-agents-and-instruction-files-stay-in-the-selected-scope"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Installed extensions, coding agents, and instruction files stay in the selected scope

## Statement

Installed-extension operations, coding-agent configured membership and membership changes, and instruction-file inspection, enablement, and disablement shall use the selected project or user workspace and its native files for workspace results, suggested actions, and changes, default to project scope when no workspace scope is selected, name only selected-scope native files in any permission guidance they emit, and preserve the other scope's workspace and native files.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/installed-state-stays-in-selected-scope`.

- `apps/cli/src/root/scope-contract.ts`

- [`apps/cli/src/root/agents/list.ts`](<../../apps/cli/src/root/agents/list.ts>)

- [`apps/cli/src/root/agents/add.ts`](<../../apps/cli/src/root/agents/add.ts>)

- [`apps/cli/src/root/agents/remove.ts`](<../../apps/cli/src/root/agents/remove.ts>)

- [`apps/cli/src/root/instructions.ts`](<../../apps/cli/src/root/instructions.ts>)

- [`docs/architecture/workspace/agents.md`](<../../docs/architecture/workspace/agents.md>)

- [`docs/architecture/workspace/instruction-files.md`](<../../docs/architecture/workspace/instruction-files.md>)

- [`apps/cli-e2e/src/scope-consistency.e2e.test.ts`](<../../apps/cli-e2e/src/scope-consistency.e2e.test.ts>)

- [`apps/cli-e2e/src/activation-lifecycle.e2e.test.ts`](<../../apps/cli-e2e/src/activation-lifecycle.e2e.test.ts>)

## Evidence

Runs Pack install, show, lint and unpack in a populated user workspace and verifies that the populated project workspace and native projections remain byte-identical.

Process checks using decision-table, example (per-change).

Separate built CLI invocations establish explicit and default workspace scope through the registered commands, observe persisted extension state, agent membership, and instruction-file settings, and read actual project-versus-home native output content.

## Verification

- [Acceptance process checks in installed-state-stays-in-selected-scope.e2e.test.ts](<../../apps/cli-e2e/src/installed-state-stays-in-selected-scope.e2e.test.ts>)
- [Additional process checks in scope-consistency.e2e.test.ts](<../../apps/cli-e2e/src/scope-consistency.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/installed-state-stays-in-selected-scope.requirement.spec.md#installed-extensions-coding-agents-and-instruction-files-stay-in-the-selected-scope>)
