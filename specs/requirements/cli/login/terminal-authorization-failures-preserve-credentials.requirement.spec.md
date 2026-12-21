---
type: requirement-spec
id: cli_login_terminal-authorization-failures-preserve-credentials
verification:
  - name: "Acceptance memory checks in terminal-authorization-failures-preserve-credentials.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/terminal-authorization-failures-preserve-credentials.test.ts
  - name: "Additional process checks in login.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts
---

# Denied and expired sign-ins leave saved sessions unchanged

## Statement

When a pending device authorization is denied or expires, including expiry reached before a requested wait bound, a device sign-in wait shall report the corresponding failure, remove that pending authorization, and leave saved credentials unchanged.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/terminal-authorization-failures-preserve-credentials`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](../../../../packages/supporting/registry-access/src/authentication/device-login.ts)

## Evidence

Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.

Memory checks using example (per-change).
