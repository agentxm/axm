---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/resume-requires-matching-pending-authorization.requirement.spec.md#sign-in-resumes-only-its-registry-authorization"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sign-in resumes only its Registry authorization

## Statement

When a device sign-in wait finds a pending authorization that belongs to another Registry, AXM shall report the mismatch without polling, replacing that authorization, or changing saved credentials.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/resume-requires-matching-pending-authorization`.

- [`packages/supporting/registry-access/src/authentication/device-login.ts`](<../../packages/supporting/registry-access/src/authentication/device-login.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in resume-requires-matching-pending-authorization.test.ts](<../../packages/supporting/registry-access/src/authentication/resume-requires-matching-pending-authorization.test.ts>)

---

[View source](<../../specs/requirements/cli/login/resume-requires-matching-pending-authorization.requirement.spec.md#sign-in-resumes-only-its-registry-authorization>)
