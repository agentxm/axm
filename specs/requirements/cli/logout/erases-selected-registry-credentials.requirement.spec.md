---
type: requirement-spec
id: cli_logout_erases-selected-registry-credentials
verification:
  - name: "Memory checks in erases-selected-registry-credentials.test.ts"
    source: ../../../../packages/supporting/registry-access/src/credentials/erases-selected-registry-credentials.test.ts
---

# Sign-out removes only the selected Registry session

## Statement

When logout finds saved credentials, AXM shall remove the session saved for the selected Registry's origin, whichever equivalent spelling selected it, even if remote revocation fails, leaving every other origin's credentials available.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/logout/erases-selected-registry-credentials`.

- [`packages/supporting/registry-access/src/authentication/logout.ts`](../../../../packages/supporting/registry-access/src/authentication/logout.ts)

- [`cli/credentials-stay-with-their-registry`](../credentials-stay-with-their-registry.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
