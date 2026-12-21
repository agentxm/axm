---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/replaces-an-expired-attached-sign-in-once.requirement.spec.md#an-attached-sign-in-replaces-one-expired-authorization-transaction"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An attached sign-in replaces one expired authorization transaction

## Statement

While a person remains attached to browser or device-code sign-in, AXM shall replace the first expired transaction once with fresh authorization material and announce the replacement, allow fifteen minutes for each browser transaction, stop on the second expiry without changing credentials, and never replace an expired transaction in machine-output or unattended sign-in.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/replaces-an-expired-attached-sign-in-once`.

## Evidence

Platform checks using example (per-change).

Loopback examples acquire and release native HTTP listeners; device examples substitute the Registry and storage ports.

The test clock advances real listener waits; these examples do not open an external browser or wait fifteen real minutes. To close this gap, combine with released browser sign-in verification.

## Verification

- [Platform checks in replaces-an-expired-attached-sign-in-once.test.ts](<../../packages/supporting/registry-access/src/authentication/replaces-an-expired-attached-sign-in-once.test.ts>)

---

[View source](<../../specs/requirements/cli/login/replaces-an-expired-attached-sign-in-once.requirement.spec.md#an-attached-sign-in-replaces-one-expired-authorization-transaction>)
