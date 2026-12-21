---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/logout/erases-selected-registry-credentials.requirement.spec.md#sign-out-removes-only-the-selected-registry-session"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sign-out removes only the selected Registry session

## Statement

When logout finds saved credentials, AXM shall remove the session saved for the selected Registry's origin, whichever equivalent spelling selected it, even if remote revocation fails, leaving every other origin's credentials available.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/logout/erases-selected-registry-credentials`.

- [`packages/supporting/registry-access/src/authentication/logout.ts`](<../../packages/supporting/registry-access/src/authentication/logout.ts>)

- [`cli/credentials-stay-with-their-registry`](<cli-credentials-stay-with-their-registry.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in erases-selected-registry-credentials.test.ts](<../../packages/supporting/registry-access/src/credentials/erases-selected-registry-credentials.test.ts>)

---

[View source](<../../specs/requirements/cli/logout/erases-selected-registry-credentials.requirement.spec.md#sign-out-removes-only-the-selected-registry-session>)
