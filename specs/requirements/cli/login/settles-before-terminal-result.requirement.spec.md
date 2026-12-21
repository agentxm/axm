---
type: requirement-spec
id: cli_login_settles-before-terminal-result
verification:
  - name: "Memory checks in login-settles-before-result.test.ts"
    source: ../../../../apps/cli/src/root/auth/login-settles-before-result.test.ts
---

# Login settles and drains progress before delivering its terminal result

## Statement

For retained sessions, successful approval, pending initiation, elapsed or stopped waits, and terminal authorization failures, login shall settle its operation and drain its progress before invoking its single terminal result writer.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

The Output service records writer invocation; independent OS pipe scheduling is not an ordering assertion.

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/settles-before-terminal-result`.

- [`apps/cli/src/root/auth/login.ts`](../../../../apps/cli/src/root/auth/login.ts)

- [`apps/cli/src/operation-lifecycle.ts`](../../../../apps/cli/src/operation-lifecycle.ts)

## Evidence

Memory checks using example (per-change).
