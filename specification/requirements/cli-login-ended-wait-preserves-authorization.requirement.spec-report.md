---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/ended-wait-preserves-authorization.requirement.spec.md#a-wait-that-ends-without-approval-leaves-sign-in-resumable"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A wait that ends without approval leaves sign-in resumable

## Statement

When a device sign-in wait ends before authorization completes — because the requested timeout elapsed or because a person stopped waiting — AXM shall report pending human approval with resume instructions and preserve the pending authorization and existing credentials.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/ended-wait-preserves-authorization`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in ended-wait-preserves-authorization.test.ts](<../../packages/supporting/registry-access/src/authentication/ended-wait-preserves-authorization.test.ts>)

---

[View source](<../../specs/requirements/cli/login/ended-wait-preserves-authorization.requirement.spec.md#a-wait-that-ends-without-approval-leaves-sign-in-resumable>)
