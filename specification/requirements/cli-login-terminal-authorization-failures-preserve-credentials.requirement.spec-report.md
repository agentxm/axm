---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/terminal-authorization-failures-preserve-credentials.requirement.spec.md#denied-and-expired-sign-ins-leave-saved-sessions-unchanged"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Denied and expired sign-ins leave saved sessions unchanged

## Statement

When a pending device authorization is denied or expires, including expiry reached before a requested wait bound, a device sign-in wait shall report the corresponding failure, remove that pending authorization, and leave saved credentials unchanged.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/terminal-authorization-failures-preserve-credentials`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.

Memory checks using example (per-change).

## Verification

- [Acceptance memory checks in terminal-authorization-failures-preserve-credentials.test.ts](<../../packages/supporting/registry-access/src/authentication/terminal-authorization-failures-preserve-credentials.test.ts>)
- [Additional process checks in login.e2e.test.ts](<../../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/login/terminal-authorization-failures-preserve-credentials.requirement.spec.md#denied-and-expired-sign-ins-leave-saved-sessions-unchanged>)
