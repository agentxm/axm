---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/settings-contract/agent-membership-is-the-only-agent-selection.requirement.spec.md#workspace-settings-select-agents-only-through-the-workspace-agent-list"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Workspace settings select agents only through the workspace agent list

## Statement

Workspace settings shall express agent selection only through the workspace agent list, and shall reject an extension entry that declares its own agent subset with an error naming that key.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

The product reads settings with excess keys treated as errors, so decoding here with the same option observes the product's acceptance boundary.

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `settings-contract/agent-membership-is-the-only-agent-selection`.

- [`settings-contract/published-settings-schema-agrees-with-accepted-input`](<settings-contract-published-settings-schema-agrees-with-accepted-input.requirement.spec-report.md>)

- `cli/settings-validity-gates-operations`

## Evidence

Memory checks using example, contract (per-change).

## Verification

- [Memory checks in agent-membership-is-the-only-agent-selection.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/settings/agent-membership-is-the-only-agent-selection.test.ts>)

---

[View source](<../../specs/requirements/settings-contract/agent-membership-is-the-only-agent-selection.requirement.spec.md#workspace-settings-select-agents-only-through-the-workspace-agent-list>)
