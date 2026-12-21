---
type: requirement-spec
id: cli_login_rejects-inconsistent-flow-options
verification:
  - name: "Memory checks in rejects-inconsistent-flow-options.test.ts"
    source: ../../../../apps/cli/src/root/auth/rejects-inconsistent-flow-options.test.ts
---

# Sign-in rejects inconsistent flow options

## Statement

When sign-in options request a restart without device-code sign-in or a wait bound that is not a positive number of seconds, AXM shall report usage failure before changing credentials or pending authorization, and shall document the single-invocation bounded device sign-in wait.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/rejects-inconsistent-flow-options`.

- [`apps/cli/src/root/auth/login.ts`](../../../../apps/cli/src/root/auth/login.ts)

## Evidence

Memory checks using example (per-change).
