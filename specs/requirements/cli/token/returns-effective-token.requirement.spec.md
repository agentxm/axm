---
type: requirement-spec
id: cli_token_returns-effective-token
verification:
  - name: "Acceptance memory checks in token-returns-effective-token.test.ts"
    source: ../../../../apps/cli/src/root/auth/token-returns-effective-token.test.ts
  - name: "Additional process checks in auth.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/auth.e2e.test.ts
---

# Token output exposes the effective credential on request

## Statement

When a credential is available and raw token output is requested or stdout is an interactive terminal, axm token show shall write that credential alone, followed by one newline, to stdout and nothing else there.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/token/returns-effective-token`.

- [`apps/cli/src/root/auth/token.ts`](../../../../apps/cli/src/root/auth/token.ts)

## Evidence

This Vitest entrypoint executes the imported cli-commands/auth/token/token.e2e.ts scenarios through real CLI processes. They observe raw/JSON token stdout. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.

Memory checks using example (per-change).
