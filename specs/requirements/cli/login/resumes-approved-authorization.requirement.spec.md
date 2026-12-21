---
type: requirement-spec
id: cli_login_resumes-approved-authorization
verification:
  - name: "Acceptance memory checks in resumes-approved-authorization.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/resumes-approved-authorization.test.ts
  - name: "Additional process checks in login.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts
---

# Approved device sign-in establishes the selected Registry session

## Statement

When a pending device authorization is approved, a bounded device sign-in wait (login --wait-for-human) shall save the issued credentials for its Registry, clear the pending authorization, and make that session available to subsequent commands.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/resumes-approved-authorization`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](../../../../packages/supporting/registry-access/src/authentication/device-login.ts)

## Evidence

Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.

Memory checks using example (per-change).
