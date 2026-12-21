---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/rejects-inconsistent-flow-options.requirement.spec.md#sign-in-rejects-inconsistent-flow-options"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sign-in rejects inconsistent flow options

## Statement

When sign-in options request a restart without device-code sign-in or a wait bound that is not a positive number of seconds, AXM shall report usage failure before changing credentials or pending authorization, and shall document the single-invocation bounded device sign-in wait.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/rejects-inconsistent-flow-options`.

- [`apps/cli/src/root/auth/login.ts`](<../../apps/cli/src/root/auth/login.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in rejects-inconsistent-flow-options.test.ts](<../../apps/cli/src/root/auth/rejects-inconsistent-flow-options.test.ts>)

---

[View source](<../../specs/requirements/cli/login/rejects-inconsistent-flow-options.requirement.spec.md#sign-in-rejects-inconsistent-flow-options>)
