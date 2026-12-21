---
type: requirement-spec
id: settings-contract_agent-membership-is-the-only-agent-selection
verification:
  - name: "Memory checks in agent-membership-is-the-only-agent-selection.test.ts"
    source: ../../../packages/core/workspace-kernel/src/workspace-state/desired/settings/agent-membership-is-the-only-agent-selection.test.ts
---

# Workspace settings select agents only through the workspace agent list

## Statement

Workspace settings shall express agent selection only through the workspace agent list, and shall reject an extension entry that declares its own agent subset with an error naming that key.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

The product reads settings with excess keys treated as errors, so decoding here with the same option observes the product's acceptance boundary.

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `settings-contract/agent-membership-is-the-only-agent-selection`.

- [`settings-contract/published-settings-schema-agrees-with-accepted-input`](published-settings-schema-agrees-with-accepted-input.requirement.spec.md)

- `cli/settings-validity-gates-operations`

## Evidence

Memory checks using example, contract (per-change).
