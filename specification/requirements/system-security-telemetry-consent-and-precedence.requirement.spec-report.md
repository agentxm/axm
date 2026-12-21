---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/security/telemetry-consent-and-precedence.requirement.spec.md#telemetry-defaults-on-with-environment-opt-outs"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Telemetry defaults on with environment opt-outs

## Statement

Telemetry shall default to usage and errors when AXM_TELEMETRY is absent, honor any nonempty DO_NOT_TRACK or DISABLE_TELEMETRY before AXM_TELEMETRY, accept only the exact AXM_TELEMETRY values 1 or true for usage and errors, errors for errors only, and 0 or false for off, treat empty or unrecognized AXM_TELEMETRY as off, apply the same rules in CI, and read no telemetry control from committed workspace configuration.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)

## Rationale

The user controls which activity leaves the workspace. Even a failure can include private context.

### Origin

Established as `system/security/telemetry-consent-and-precedence`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in telemetry-consent-and-precedence.test.ts](<../../apps/cli/src/telemetry/telemetry-consent-and-precedence.test.ts>)

---

[View source](<../../specs/requirements/system/security/telemetry-consent-and-precedence.requirement.spec.md#telemetry-defaults-on-with-environment-opt-outs>)
