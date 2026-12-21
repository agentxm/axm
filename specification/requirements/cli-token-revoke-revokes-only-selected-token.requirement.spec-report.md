---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/token/revoke/revokes-only-selected-token.requirement.spec.md#token-revocation-names-the-selected-credential"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Token revocation names the selected credential

## Statement

When token revoke is requested, AXM shall request deletion of the selected token identifier once, without asking the signed-in person for further verification, and report success only after the Registry accepts deletion.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/token/revoke/revokes-only-selected-token`.

- [`packages/supporting/registry-access/src/authentication/tokens.ts`](<../../packages/supporting/registry-access/src/authentication/tokens.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in revoke-revokes-only-selected-token.test.ts](<../../packages/supporting/registry-access/src/authentication/tokens/revoke-revokes-only-selected-token.test.ts>)

---

[View source](<../../specs/requirements/cli/token/revoke/revokes-only-selected-token.requirement.spec.md#token-revocation-names-the-selected-credential>)
