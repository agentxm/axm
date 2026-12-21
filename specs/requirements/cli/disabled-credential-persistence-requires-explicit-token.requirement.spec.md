---
type: requirement-spec
id: cli_disabled-credential-persistence-requires-explicit-token
verification:
  - name: "Memory checks in disabled-credential-persistence-requires-explicit-token.test.ts"
    source: ../../../packages/supporting/registry-access/src/credentials/disabled-credential-persistence-requires-explicit-token.test.ts
---

# Environments without session storage require explicit tokens

## Statement

When persisted credentials are disabled, AXM shall refuse sign-in and saved-session authentication with the explicit-token policy failure while allowing commands to use an explicitly supplied environment token or the workload token a GitHub Actions identity is exchanged for.

## Applies to

**Targets:** [Registry Access](../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/disabled-credential-persistence-requires-explicit-token`.

- [`packages/supporting/registry-access/src/credentials/credential-store.ts`](../../../packages/supporting/registry-access/src/credentials/credential-store.ts)

## Evidence

Memory checks using example (per-change).

The refusal is the typed explicit-token policy failure; that the boundary renders it as `auth_required` naming AXM_TOKEN_FILE is a rendering decision this capability cannot observe, witnessed by apps/cli/src/feature-errors.test.ts. To close this gap, an apps/cli specification owns the rendered explicit-token guidance, or the guidance becomes a carried field of the typed failure.
