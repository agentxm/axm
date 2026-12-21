---
type: requirement-spec
id: cli_login_retains-issued-session-when-identity-unavailable
verification:
  - name: "Memory checks in retains-issued-session-when-identity-unavailable.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/retains-issued-session-when-identity-unavailable.test.ts
---

# Sign-in retains an issued session when identity lookup is unavailable

## Statement

When device authorization issues a session but identity lookup is temporarily unavailable, AXM shall retain the usable session without presenting an unverified identity, allowing later identity inspection to report the canonical Registry account.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/retains-issued-session-when-identity-unavailable`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](../../../../packages/supporting/registry-access/src/authentication/device-login.ts)

## Evidence

Memory checks using example (per-change).
