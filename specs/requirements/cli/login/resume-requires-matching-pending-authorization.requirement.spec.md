---
type: requirement-spec
id: cli_login_resume-requires-matching-pending-authorization
verification:
  - name: "Memory checks in resume-requires-matching-pending-authorization.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/resume-requires-matching-pending-authorization.test.ts
---

# Sign-in resumes only its Registry authorization

## Statement

When a device sign-in wait finds a pending authorization that belongs to another Registry, AXM shall report the mismatch without polling, replacing that authorization, or changing saved credentials.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/resume-requires-matching-pending-authorization`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](../../../../packages/supporting/registry-access/src/authentication/device-login.ts)

## Evidence

Memory checks using example (per-change).
