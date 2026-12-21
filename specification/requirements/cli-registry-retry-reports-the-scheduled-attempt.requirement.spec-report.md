---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/registry-retry-reports-the-scheduled-attempt.requirement.spec.md#an-automatic-registry-retry-tells-people-what-will-happen-next"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An automatic registry retry tells people what will happen next

## Statement

For each scheduled registry retry, AXM shall give people one notice naming the task, delay, next attempt and attempt limit, omit it in quiet mode, reserve raw request diagnostics for human debug output and preserve the corresponding machine wait and wait-end events when progress is enabled.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/registry-retry-reports-the-scheduled-attempt`.

- [`cli/retried-work-names-the-attempt-in-flight`](<cli-retried-work-names-the-attempt-in-flight.requirement.spec-report.md>)

- [`packages/supporting/registry-client/src/request-policy.test.ts`](<../../packages/supporting/registry-client/src/request-policy.test.ts>)

## Evidence

Memory checks using example (per-change).

The production operation observer and logger write to in-memory streams from a supplied retry decision. The registry request policy owns scheduling and the in-flight attempt is a separate observation.

## Verification

- [Memory checks in registry-retry-reports-the-scheduled-attempt.test.ts](<../../apps/cli/src/registry-retry-reports-the-scheduled-attempt.test.ts>)

---

[View source](<../../specs/requirements/cli/registry-retry-reports-the-scheduled-attempt.requirement.spec.md#an-automatic-registry-retry-tells-people-what-will-happen-next>)
