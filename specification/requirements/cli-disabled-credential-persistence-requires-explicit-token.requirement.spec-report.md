---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/disabled-credential-persistence-requires-explicit-token.requirement.spec.md#environments-without-session-storage-require-explicit-tokens"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Environments without session storage require explicit tokens

## Statement

When persisted credentials are disabled, AXM shall refuse sign-in and saved-session authentication with the explicit-token policy failure while allowing commands to use an explicitly supplied environment token or the workload token a GitHub Actions identity is exchanged for.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/disabled-credential-persistence-requires-explicit-token`.

- [`packages/supporting/registry-access/src/credentials/credential-store.ts`](<../../packages/supporting/registry-access/src/credentials/credential-store.ts>)

## Evidence

Memory checks using example (per-change).

The refusal is the typed explicit-token policy failure; that the boundary renders it as `auth_required` naming AXM_TOKEN_FILE is a rendering decision this capability cannot observe, witnessed by apps/cli/src/feature-errors.test.ts. To close this gap, an apps/cli specification owns the rendered explicit-token guidance, or the guidance becomes a carried field of the typed failure.

## Verification

- [Memory checks in disabled-credential-persistence-requires-explicit-token.test.ts](<../../packages/supporting/registry-access/src/credentials/disabled-credential-persistence-requires-explicit-token.test.ts>)

---

[View source](<../../specs/requirements/cli/disabled-credential-persistence-requires-explicit-token.requirement.spec.md#environments-without-session-storage-require-explicit-tokens>)
