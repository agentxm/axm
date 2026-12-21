---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/device-sign-in-waits-in-one-invocation.requirement.spec.md#device-sign-in-can-start-and-finish-in-one-bounded-invocation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Device sign-in can start and finish in one bounded invocation

## Statement

Human-text device sign-in shall wait for approval even without prompt permission; when sign-in requests a wait of N seconds, AXM shall use device-code sign-in whether or not it was named, start or reuse the selected Registry's device authorization, wait no longer than N seconds or the code's remaining lifetime, save approved credentials before reporting one final result, leave a still-valid authorization resumable when the bound elapses, and shall not open a browser or copy the code in unattended mode.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/device-sign-in-waits-in-one-invocation`.

- [`packages/supporting/registry-access/src/authentication/login.ts`](<../../packages/supporting/registry-access/src/authentication/login.ts>)

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.

Memory checks using example (per-change).

The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.

## Verification

- [Acceptance memory checks in device-sign-in-waits-in-one-invocation.test.ts](<../../packages/supporting/registry-access/src/authentication/device-sign-in-waits-in-one-invocation.test.ts>)
- [Additional process checks in workspace-auth-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts>)
- [Additional process checks in login.e2e.test.ts](<../../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/login/device-sign-in-waits-in-one-invocation.requirement.spec.md#device-sign-in-can-start-and-finish-in-one-bounded-invocation>)
