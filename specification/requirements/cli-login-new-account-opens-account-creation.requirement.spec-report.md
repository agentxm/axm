---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/new-account-opens-account-creation.requirement.spec.md#new-account-sign-in-opens-account-creation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# New-account sign-in opens account creation

## Statement

When login requests a new account, AXM shall carry prompt=create on the browser authorization request and, when using a device code, tell the person to use Sign up on the sign-in page without changing the device verification link or emitting prose in machine output.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/new-account-opens-account-creation`.

## Evidence

Platform checks using example (per-change).

Browser selection creates a native loopback listener; the authorization and presentation ports are observed in memory.

The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.

## Verification

- [Acceptance platform checks in new-account-opens-account-creation.test.ts](<../../packages/supporting/registry-access/src/authentication/new-account-opens-account-creation.test.ts>)
- [Additional process checks in workspace-auth-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/login/new-account-opens-account-creation.requirement.spec.md#new-account-sign-in-opens-account-creation>)
