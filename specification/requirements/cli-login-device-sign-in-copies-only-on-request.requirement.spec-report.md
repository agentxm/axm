---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/device-sign-in-copies-only-on-request.requirement.spec.md#device-sign-in-leaves-the-clipboard-alone-unless-asked"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Device sign-in leaves the clipboard alone unless asked

## Statement

Device sign-in shall not write to the clipboard unless the person asks for a copy while the sign-in waits.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

The copy a person asks for runs through the application's wait, which this capability does not drive; the examples observe that the sign-in itself never copies.

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/device-sign-in-copies-only-on-request`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in device-sign-in-copies-only-on-request.test.ts](<../../packages/supporting/registry-access/src/authentication/device-sign-in-copies-only-on-request.test.ts>)

---

[View source](<../../specs/requirements/cli/login/device-sign-in-copies-only-on-request.requirement.spec.md#device-sign-in-leaves-the-clipboard-alone-unless-asked>)
