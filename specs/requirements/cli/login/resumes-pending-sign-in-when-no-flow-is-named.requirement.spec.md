---
type: requirement-spec
id: cli_login_resumes-pending-sign-in-when-no-flow-is-named
verification:
  - name: "Memory checks in resumes-pending-sign-in-when-no-flow-is-named.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/resumes-pending-sign-in-when-no-flow-is-named.test.ts
---

# Signing in again picks up a sign-in that is still pending

## Statement

When sign-in names no flow and an unexpired device authorization is pending for the selected Registry, AXM shall wait on that authorization instead of starting a new sign-in, without saying it fell back to device-code sign-in.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

A display is set, so without a pending authorization the same environment would choose browser sign-in.

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/resumes-pending-sign-in-when-no-flow-is-named`.

- [`packages/supporting/registry-access/src/authentication/login.ts`](../../../../packages/supporting/registry-access/src/authentication/login.ts)

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](../../../../packages/supporting/registry-access/src/authentication/device-login.ts)

## Evidence

Memory checks using example (per-change).
