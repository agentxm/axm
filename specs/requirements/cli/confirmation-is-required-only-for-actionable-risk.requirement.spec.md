---
type: requirement-spec
id: cli_confirmation-is-required-only-for-actionable-risk
verification:
  - name: "Memory checks in confirmation-is-required-only-for-actionable-risk.test.ts"
    source: ../../../packages/core/workspace-kernel/src/planning/plan/confirmation-is-required-only-for-actionable-risk.test.ts
---

# A person is asked to confirm only when the plan carries a risk worth confirming

## Statement

An apply whose plan carries no confirmable risk shall proceed without asking, an apply with nothing to do shall finish without asking, and an apply whose plan carries a confirmable risk shall ask when a prompt can open, honor a declined answer by changing nothing, and stop as approval required when no prompt can open.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

That a real plan carries the confirmable `replace-workspace-authority` risk is witnessed by cli/demote/preview-is-pure at the owning feature; this specification owns only what the resolution does with such a risk.

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/confirmation-is-required-only-for-actionable-risk`.

- [`cli/machine-mode-never-prompts`](machine-mode-never-prompts.requirement.spec.md)

- [`cli/preview-does-not-consume-approval`](preview-does-not-consume-approval.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

Whether a confirmation opens is decided by the execution resolution over a prepared candidate's risk conditions; no process or filesystem fact is involved.
