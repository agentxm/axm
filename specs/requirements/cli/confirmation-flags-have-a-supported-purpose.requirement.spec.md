---
type: requirement-spec
id: cli_confirmation-flags-have-a-supported-purpose
verification:
  - name: "Platform checks in confirmation-flags-have-a-supported-purpose.test.ts"
    source: ../../../apps/cli/src/root/shared/confirmation-flags-have-a-supported-purpose.test.ts
---

# Advance approval is offered only where it settles one documented decision

## Statement

A command shall accept the advance-approval flag only when it documents the one confirmation that flag settles, an invocation carrying the flag shall change that command's outcome exactly as documented, and every other command shall reject the flag and its short spelling before any work begins.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/confirmation-flags-have-a-supported-purpose`.

- [`cli/demote/preview-is-pure`](demote/preview-is-pure.requirement.spec.md)

- [`cli/setup/unattended-apply-requires-explicit-intent`](setup/unattended-apply-requires-explicit-intent.requirement.spec.md)

- [`cli/login/preapproval-requests-new-sign-in`](login/preapproval-requests-new-sign-in.requirement.spec.md)

## Evidence

Platform checks using contract, example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
