---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/reuses-pending-authorization.requirement.spec.md#repeated-sign-in-preserves-pending-authorization"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Repeated sign-in preserves pending authorization

## Statement

When a device authorization is unexpired, AXM shall reuse it for the same Registry, refuse a request for a different Registry without changing it, and replace it only when restart is explicitly requested.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/reuses-pending-authorization`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Memory checks using example (per-change).

The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.

## Verification

- [Acceptance memory checks in reuses-pending-authorization.test.ts](<../../packages/supporting/registry-access/src/authentication/reuses-pending-authorization.test.ts>)
- [Additional process checks in workspace-auth-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/login/reuses-pending-authorization.requirement.spec.md#repeated-sign-in-preserves-pending-authorization>)
