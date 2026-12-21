---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/reliability/failure-diagnostics-can-be-reviewed-and-exported.requirement.spec.md#terminal-failure-diagnostics-remain-locally-reviewable-with-telemetry-disabled"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Terminal failure diagnostics remain locally reviewable with telemetry disabled

## Statement

A failed invocation shall expose the same Diagnostic ID in its terminal output and bounded local record independently of remote telemetry consent, and AXM shall export that record only to a new local file after the operator supplies the SHA-256 of the exact content they reviewed, without transmitting local messages, stacks or paths. An existing export destination shall fail with conflict and exit 6, while a review hash mismatch or directory I/O failure shall fail with validation and exit 9. Any remotely eligible source frames shall contain only AXM-owned module names and source-relative locations verified against the reporting build.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

The selected user home is writable and the retained record has not expired or been evicted.

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `system/reliability/failure-diagnostics-can-be-reviewed-and-exported`.

- [`system/security/telemetry-consent-and-precedence`](<system-security-telemetry-consent-and-precedence.requirement.spec-report.md>)

- [`system/reliability/telemetry-failure-never-alters-outcomes`](<system-reliability-telemetry-failure-never-alters-outcomes.requirement.spec-report.md>)

## Evidence

Process checks using example (per-change).

The built CLI must retain the failure after its invocation ends, expose its identity through both human and machine output, and admit a separate review and export invocation under the selected user home.

## Verification

- [Process checks in failure-diagnostics-can-be-reviewed-and-exported.e2e.test.ts](<../../apps/cli-e2e/src/failure-diagnostics-can-be-reviewed-and-exported.e2e.test.ts>)

---

[View source](<../../specs/requirements/system/reliability/failure-diagnostics-can-be-reviewed-and-exported.requirement.spec.md#terminal-failure-diagnostics-remain-locally-reviewable-with-telemetry-disabled>)
