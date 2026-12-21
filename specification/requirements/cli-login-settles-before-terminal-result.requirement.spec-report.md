---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/settles-before-terminal-result.requirement.spec.md#login-settles-and-drains-progress-before-delivering-its-terminal-result"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Login settles and drains progress before delivering its terminal result

## Statement

For retained sessions, successful approval, pending initiation, elapsed or stopped waits, and terminal authorization failures, login shall settle its operation and drain its progress before invoking its single terminal result writer.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

The Output service records writer invocation; independent OS pipe scheduling is not an ordering assertion.

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/settles-before-terminal-result`.

- [`apps/cli/src/root/auth/login.ts`](<../../apps/cli/src/root/auth/login.ts>)

- [`apps/cli/src/operation-lifecycle.ts`](<../../apps/cli/src/operation-lifecycle.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in login-settles-before-result.test.ts](<../../apps/cli/src/root/auth/login-settles-before-result.test.ts>)

---

[View source](<../../specs/requirements/cli/login/settles-before-terminal-result.requirement.spec.md#login-settles-and-drains-progress-before-delivering-its-terminal-result>)
