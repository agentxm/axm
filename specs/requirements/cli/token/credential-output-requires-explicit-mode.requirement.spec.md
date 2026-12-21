---
type: requirement-spec
id: cli_token_credential-output-requires-explicit-mode
quality_attributes: [security]
verification:
  - name: "Memory checks in credential-output-requires-explicit-mode.test.ts"
    source: ../../../../apps/cli/src/root/auth/credential-output-requires-explicit-mode.test.ts
---

# Credential export needs an explicit, secret-safe output mode

## Statement

When axm token show is asked for JSON output, or without --plain while stdout is not an interactive terminal, AXM shall report a usage failure before resolving or refreshing any credential, and shall write no credential.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/token/credential-output-requires-explicit-mode`.

- [`apps/cli/src/root/auth/token.ts`](../../../../apps/cli/src/root/auth/token.ts)

## Evidence

Memory checks using example (per-change).
