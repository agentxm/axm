---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/local-tracing-identifies-commands.requirement.spec.md#local-traces-identify-the-dispatched-command-without-its-private-operands"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local traces identify the dispatched command without its private operands

## Statement

An explicitly traced invocation shall identify the parser-validated command route, execution mode selected from parsed inputs, and semantic outcome using the registered command vocabulary, including built-in and failing dispatch paths, without recording private operands.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/local-tracing-identifies-commands`.

## Evidence

Platform checks using decision-table, example (per-change).

The production parser and dispatcher traverse the real command tree with production runtime services and a recording Output; the tracer records emitted command facts without asserting OTLP delivery.

## Verification

- [Platform checks in local-tracing-identifies-commands.test.ts](<../../apps/cli/src/cli-runtime/local-tracing-identifies-commands.test.ts>)

---

[View source](<../../specs/requirements/cli/local-tracing-identifies-commands.requirement.spec.md#local-traces-identify-the-dispatched-command-without-its-private-operands>)
