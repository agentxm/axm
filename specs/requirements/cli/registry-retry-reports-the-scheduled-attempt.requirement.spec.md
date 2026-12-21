---
type: requirement-spec
id: cli_registry-retry-reports-the-scheduled-attempt
verification:
  - name: "Memory checks in registry-retry-reports-the-scheduled-attempt.test.ts"
    source: ../../../apps/cli/src/registry-retry-reports-the-scheduled-attempt.test.ts
---

# An automatic registry retry tells people what will happen next

## Statement

For each scheduled registry retry, AXM shall give people one notice naming the task, delay, next attempt and attempt limit, omit it in quiet mode, reserve raw request diagnostics for human debug output and preserve the corresponding machine wait and wait-end events when progress is enabled.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/registry-retry-reports-the-scheduled-attempt`.

- [`cli/retried-work-names-the-attempt-in-flight`](retried-work-names-the-attempt-in-flight.requirement.spec.md)

- [`packages/supporting/registry-client/src/request-policy.test.ts`](../../../packages/supporting/registry-client/src/request-policy.test.ts)

## Evidence

Memory checks using example (per-change).

The production operation observer and logger write to in-memory streams from a supplied retry decision. The registry request policy owns scheduling and the in-flight attempt is a separate observation.
