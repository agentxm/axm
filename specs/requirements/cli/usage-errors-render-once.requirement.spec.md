---
type: requirement-spec
id: cli_usage-errors-render-once
verification:
  - name: "Process checks in usage-errors-render-once.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/usage-errors-render-once.e2e.test.ts
---

# Usage failures show a synopsis followed by one error block

## Statement

A parser usage failure shall exit 2 with a command synopsis, full help invocation and one Usage error block in human output or one structured failure document with code usage in machine output.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/usage-errors-render-once`.

- [`cli/command-help-is-complete`](command-help-is-complete.requirement.spec.md)

## Evidence

Process checks using example (per-change).

Duplicate rendering is observable across the built process stdout and stderr boundaries.
