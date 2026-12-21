---
type: requirement-spec
id: cli_preview-does-not-consume-approval
verification:
  - name: "Memory checks in preview-does-not-consume-approval.test.ts"
    source: ../../../packages/core/workspace-kernel/src/planning/plan/preview-does-not-consume-approval.test.ts
---

# A preview reads the same with or without advance approval and spends none of it

## Statement

When a command that offers both assessment and advance approval runs in preview mode, it shall render the same candidate whether or not approval accompanies the request, shall ask for no confirmation, and a later unattended apply without approval shall still stop as approval required with nothing changed.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

That a real workspace plan carries the confirmable `replace-workspace-authority` risk is witnessed by cli/demote/preview-is-pure at the owning feature; this rule owns only what a preview does with such a risk and with the approval a request carries.

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/preview-does-not-consume-approval`.

- [`cli/demote/preview-is-pure`](demote/preview-is-pure.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

Whether an approval is spent is decided by the execution resolution over one prepared candidate; no process or filesystem fact is involved.
