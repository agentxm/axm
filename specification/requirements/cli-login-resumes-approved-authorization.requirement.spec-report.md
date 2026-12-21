---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/resumes-approved-authorization.requirement.spec.md#approved-device-sign-in-establishes-the-selected-registry-session"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Approved device sign-in establishes the selected Registry session

## Statement

When a pending device authorization is approved, a bounded device sign-in wait (login --wait-for-human) shall save the issued credentials for its Registry, clear the pending authorization, and make that session available to subsequent commands.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/resumes-approved-authorization`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.

Memory checks using example (per-change).

## Verification

- [Acceptance memory checks in resumes-approved-authorization.test.ts](<../../packages/supporting/registry-access/src/authentication/resumes-approved-authorization.test.ts>)
- [Additional process checks in login.e2e.test.ts](<../../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/login/resumes-approved-authorization.requirement.spec.md#approved-device-sign-in-establishes-the-selected-registry-session>)
