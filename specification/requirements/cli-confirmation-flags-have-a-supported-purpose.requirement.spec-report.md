---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/confirmation-flags-have-a-supported-purpose.requirement.spec.md#advance-approval-is-offered-only-where-it-settles-one-documented-decision"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Advance approval is offered only where it settles one documented decision

## Statement

A command shall accept the advance-approval flag only when it documents the one confirmation that flag settles, an invocation carrying the flag shall change that command's outcome exactly as documented, and every other command shall reject the flag and its short spelling before any work begins.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/confirmation-flags-have-a-supported-purpose`.

- [`cli/demote/preview-is-pure`](<cli-demote-preview-is-pure.requirement.spec-report.md>)

- [`cli/setup/unattended-apply-requires-explicit-intent`](<cli-setup-unattended-apply-requires-explicit-intent.requirement.spec-report.md>)

- [`cli/login/preapproval-requests-new-sign-in`](<cli-login-preapproval-requests-new-sign-in.requirement.spec-report.md>)

## Evidence

Platform checks using contract, example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

## Verification

- [Platform checks in confirmation-flags-have-a-supported-purpose.test.ts](<../../apps/cli/src/root/shared/confirmation-flags-have-a-supported-purpose.test.ts>)

---

[View source](<../../specs/requirements/cli/confirmation-flags-have-a-supported-purpose.requirement.spec.md#advance-approval-is-offered-only-where-it-settles-one-documented-decision>)
