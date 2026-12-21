---
type: requirement-spec
id: cli_login_browser-completion-follows-credential-persistence
verification:
  - name: "Platform checks in browser-completion-follows-credential-persistence.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/browser-completion-follows-credential-persistence.test.ts
---

# Browser sign-in completion follows saved credentials

## Statement

For loopback sign-in, AXM shall report browser completion only after issuer validation, successful code exchange, and credential persistence, reporting callback receipt while finishing and terminal recovery on failure.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/browser-completion-follows-credential-persistence`.

- [`packages/supporting/registry-access/src/adapters/loopback-login.ts`](../../../../packages/supporting/registry-access/src/adapters/loopback-login.ts)

## Evidence

Platform checks using example (per-change).

The examples observe the streamed response from the real loopback HTTP listener while exchange and credential storage are controlled through their services.

The HTTP evidence does not establish visual rendering or a real identity-provider round trip. To close this gap, record browser verification of the provider, callback, and terminal result.
