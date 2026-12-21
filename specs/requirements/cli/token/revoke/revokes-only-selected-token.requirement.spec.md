---
type: requirement-spec
id: cli_token_revoke_revokes-only-selected-token
verification:
  - name: "Memory checks in revoke-revokes-only-selected-token.test.ts"
    source: ../../../../../packages/supporting/registry-access/src/authentication/tokens/revoke-revokes-only-selected-token.test.ts
---

# Token revocation names the selected credential

## Statement

When token revoke is requested, AXM shall request deletion of the selected token identifier once, without asking the signed-in person for further verification, and report success only after the Registry accepts deletion.

## Applies to

**Targets:** [Registry Access](../../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/token/revoke/revokes-only-selected-token`.

- [`packages/supporting/registry-access/src/authentication/tokens.ts`](../../../../../packages/supporting/registry-access/src/authentication/tokens.ts)

## Evidence

Memory checks using example (per-change).
