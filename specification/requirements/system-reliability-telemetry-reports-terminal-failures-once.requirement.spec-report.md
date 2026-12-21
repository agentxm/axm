---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/reliability/telemetry-reports-terminal-failures-once.requirement.spec.md#an-opted-in-invocation-reports-at-most-one-terminal-failure"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An opted-in invocation reports at most one terminal failure

## Statement

After consent is resolved, an opted-in invocation shall report at most one terminal failure, covering bootstrap, configuration, command, and output settlement, and shall report none for success, cancellation, or a recovered failure. A completed lint run with failing findings shall retain the issues category, and a closed output pipe shall cancel delivery with exit 141 and no error report when no command failure has already occurred; other output failures shall retain their safe channel and reason. A reported failure shall use the Diagnostic ID of the locally prepared record and rendered output independently of consent.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `system/reliability/telemetry-reports-terminal-failures-once`.

- [`system/security/telemetry-consent-and-precedence`](<system-security-telemetry-consent-and-precedence.requirement.spec-report.md>)

- [`system/reliability/telemetry-failure-never-alters-outcomes`](<system-reliability-telemetry-failure-never-alters-outcomes.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production invocation boundaries read native workspace configuration and settle faults over captured output and HTTP ports; temporary files establish configuration failure and unchanged state.

## Verification

- [Platform checks in telemetry-reports-terminal-failures-once.test.ts](<../../apps/cli/src/cli-runtime/telemetry-reports-terminal-failures-once.test.ts>)

---

[View source](<../../specs/requirements/system/reliability/telemetry-reports-terminal-failures-once.requirement.spec.md#an-opted-in-invocation-reports-at-most-one-terminal-failure>)
