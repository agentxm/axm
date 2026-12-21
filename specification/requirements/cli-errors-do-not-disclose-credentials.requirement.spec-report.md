---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/errors-do-not-disclose-credentials.requirement.spec.md#error-reports-keep-credentials-out-of-diagnostic-details"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Error reports keep credentials out of diagnostic details

## Statement

AXM shall redact credential values, including an exact credential the Registry echoed under a sensitive key and an AgentXM session, refresh, personal access, or workload token wherever it appears, from error reports and their diagnostic details in human and machine output at every supported verbosity level, from the plan result document, from the publish result's cause including a Git reason it reports, and from the failure detail a resolved unit publishes on the lifecycle event stream; and a refused Registry location or redirect shall be reported without the credentials, query, or fragment it carried.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/errors-do-not-disclose-credentials`.

- [`apps/cli/help/topics/machine-output.md`](<../../apps/cli/help/topics/machine-output.md>)

- `apps/cli/src/cli-runtime/handle-error.test.ts`

- [`apps/cli/src/cli-runtime/json-envelope.test.ts`](<../../apps/cli/src/cli-runtime/json-envelope.test.ts>)

## Evidence

Observes the shipped process streams under --json: exactly one stdout document per invocation, NDJSON diagnostics on stderr, and the redacted error envelope for failing and defect invocations — channel separation the in-memory renderer capture cannot prove.

Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.

Memory checks using decision-table, example (per-change).

The lifecycle-event example drives the projector and the redaction the producer applies. That every producer applies it before publishing is witnessed by `cli/long-running-operations-emit-lifecycle-events`. To close this gap, bind producer evidence here if a producer ever publishes a failure detail the shared redaction has not seen.

These examples exercise production error construction and channel rendering with supplied verbosity settings; they do not establish every command-specific diagnostic producer or global flag combination. To close this gap, bind process evidence for global verbosity selection and review diagnostic producers for values that bypass the shared error boundary.

## Verification

- [Acceptance memory checks in errors-do-not-disclose-credentials.test.ts](<../../apps/cli/src/app-error/errors-do-not-disclose-credentials.test.ts>)
- [Additional process checks in command.e2e.test.ts](<../../apps/cli-e2e/src/command.e2e.test.ts>)
- [Additional process checks in smoke.e2e.test.ts](<../../apps/cli-e2e/src/smoke.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Security](<../quality/security/security.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/errors-do-not-disclose-credentials.requirement.spec.md#error-reports-keep-credentials-out-of-diagnostic-details>)
