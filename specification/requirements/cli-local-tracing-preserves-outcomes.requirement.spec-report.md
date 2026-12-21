---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/local-tracing-preserves-outcomes.requirement.spec.md#local-exporter-failures-cannot-change-the-command-outcome"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local exporter failures cannot change the command outcome

## Statement

Local tracing shall preserve the command's output, result, and exit status when export fails, flush on normal shutdown within a bounded timeout, and perform no additional product reads to enrich traces.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/local-tracing-preserves-outcomes`.

## Evidence

Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.

Platform checks using example (per-change).

Successful and failing Effects run through the real exporter against rejecting and stalled loopback collectors with the live clock.

## Verification

- [Acceptance platform checks in local-tracing-preserves-outcomes.test.ts](<../../apps/cli/src/cli-runtime/local-tracing-preserves-outcomes.test.ts>)
- [Additional binary checks in binary-local-tracing.e2e.test.ts](<../../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Reliability](<../quality/reliability/reliability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/local-tracing-preserves-outcomes.requirement.spec.md#local-exporter-failures-cannot-change-the-command-outcome>)
