---
type: requirement-spec
id: cli_login_ended-wait-preserves-authorization
verification:
  - name: "Memory checks in ended-wait-preserves-authorization.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/ended-wait-preserves-authorization.test.ts
---

# A wait that ends without approval leaves sign-in resumable

## Statement

When a device sign-in wait ends before authorization completes — because the requested timeout elapsed or because a person stopped waiting — AXM shall report pending human approval with resume instructions and preserve the pending authorization and existing credentials.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/ended-wait-preserves-authorization`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](../../../../packages/supporting/registry-access/src/authentication/device-login.ts)

## Evidence

Memory checks using example (per-change).
