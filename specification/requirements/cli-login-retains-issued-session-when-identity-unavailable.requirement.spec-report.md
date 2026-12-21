---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/retains-issued-session-when-identity-unavailable.requirement.spec.md#sign-in-retains-an-issued-session-when-identity-lookup-is-unavailable"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sign-in retains an issued session when identity lookup is unavailable

## Statement

When device authorization issues a session but identity lookup is temporarily unavailable, AXM shall retain the usable session without presenting an unverified identity, allowing later identity inspection to report the canonical Registry account.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/retains-issued-session-when-identity-unavailable`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in retains-issued-session-when-identity-unavailable.test.ts](<../../packages/supporting/registry-access/src/authentication/retains-issued-session-when-identity-unavailable.test.ts>)

---

[View source](<../../specs/requirements/cli/login/retains-issued-session-when-identity-unavailable.requirement.spec.md#sign-in-retains-an-issued-session-when-identity-lookup-is-unavailable>)
