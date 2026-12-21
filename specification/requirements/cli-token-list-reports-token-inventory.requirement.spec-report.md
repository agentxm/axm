---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/token/list/reports-token-inventory.requirement.spec.md#token-listing-reports-registry-inventory-and-completeness"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Token listing reports Registry inventory and completeness

## Statement

When token list succeeds, AXM shall report Registry token metadata, each token's permission level and allowlist in the public token vocabulary, and pagination state without token secrets or the Registry's internal permission model, request exactly one selected page with a default of 50 tokens, a limit of 1–100 and an optional cursor, offer a runnable human continuation preserving the Registry and limit for an incomplete page, and report every token exactly once when following returned cursors through a stable inventory.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/token/list/reports-token-inventory`.

- [`apps/cli/src/root/auth/token.ts`](<../../apps/cli/src/root/auth/token.ts>)

## Evidence

Memory checks using example, contract (per-change).

The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.

## Verification

- [Acceptance memory checks in token-list-reports-token-inventory.test.ts](<../../apps/cli/src/root/auth/token-list-reports-token-inventory.test.ts>)
- [Additional process checks in workspace-auth-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/token/list/reports-token-inventory.requirement.spec.md#token-listing-reports-registry-inventory-and-completeness>)
