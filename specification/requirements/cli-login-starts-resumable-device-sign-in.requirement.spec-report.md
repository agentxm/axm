---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/starts-resumable-device-sign-in.requirement.spec.md#unattended-device-sign-in-returns-the-human-action"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unattended device sign-in returns the human action

## Statement

When sign-in requests machine output or explicit unattended initiation without a wait bound, AXM shall retain the pending authorization and return its verification URL, user code, expiry, and resume command selecting the same Registry without waiting for approval or opening a browser, with the CLI reporting apply/pending-human, ok false, and exit 13 while preserving the handoff. A pending sign-in for another Registry shall preserve that request and offer a recovery selecting its Registry through --registry.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

Application and process execution bindings establish the pending-human envelope and exit; these service-port examples establish retained state and handoff content.

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/starts-resumable-device-sign-in`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.

Memory checks using example (per-change).

## Verification

- [Acceptance memory checks in starts-resumable-device-sign-in.test.ts](<../../packages/supporting/registry-access/src/authentication/starts-resumable-device-sign-in.test.ts>)
- [Additional process checks in login.e2e.test.ts](<../../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/login/starts-resumable-device-sign-in.requirement.spec.md#unattended-device-sign-in-returns-the-human-action>)
