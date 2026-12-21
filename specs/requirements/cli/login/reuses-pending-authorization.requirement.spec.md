---
type: requirement-spec
id: cli_login_reuses-pending-authorization
verification:
  - name: "Acceptance memory checks in reuses-pending-authorization.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/reuses-pending-authorization.test.ts
  - name: "Additional process checks in workspace-auth-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts
---

# Repeated sign-in preserves pending authorization

## Statement

When a device authorization is unexpired, AXM shall reuse it for the same Registry, refuse a request for a different Registry without changing it, and replace it only when restart is explicitly requested.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/reuses-pending-authorization`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](../../../../packages/supporting/registry-access/src/authentication/device-login.ts)

## Evidence

Memory checks using example (per-change).

The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.
