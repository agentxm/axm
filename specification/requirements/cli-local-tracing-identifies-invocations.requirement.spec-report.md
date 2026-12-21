---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/local-tracing-identifies-invocations.requirement.spec.md#local-trace-receipts-identify-the-exact-invocation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local trace receipts identify the exact invocation

## Statement

Explicitly requested local trace receipts shall identify the invocation's exported trace and validated build provenance, distinguish traced execution from runtime startup and export finalization, and preserve command output, outcome, existing files, and private inputs.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/local-tracing-identifies-invocations`.

## Evidence

Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.

Platform checks using example (per-change).

Concurrent invocations write actual receipt files and export to a loopback OTLP receiver.

## Verification

- [Acceptance platform checks in local-tracing-identifies-invocations.test.ts](<../../apps/cli/src/cli-runtime/local-tracing-identifies-invocations.test.ts>)
- [Additional binary checks in binary-local-tracing.e2e.test.ts](<../../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Reliability](<../quality/reliability/reliability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/local-tracing-identifies-invocations.requirement.spec.md#local-trace-receipts-identify-the-exact-invocation>)
