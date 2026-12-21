---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/security/telemetry-preview-never-transmits.requirement.spec.md#telemetry-preview-shows-the-payload-without-sending-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Telemetry preview shows the payload without sending it

## Statement

When the operator enables telemetry preview, AXM shall write the exact sanitized wire payload it would otherwise send to the diagnostic channel, shall not transmit it, and shall write nothing when telemetry is off.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)

## Rationale

The user controls which activity leaves the workspace. Even a failure can include private context.

### Origin

Established as `system/security/telemetry-preview-never-transmits`.

- [`system/security/telemetry-consent-and-precedence`](<system-security-telemetry-consent-and-precedence.requirement.spec-report.md>)

- [`system/security/telemetry-payloads-respect-data-boundary`](<system-security-telemetry-payloads-respect-data-boundary.requirement.spec-report.md>)

## Evidence

Memory checks using example, contract (per-change).

## Verification

- [Memory checks in telemetry-preview-never-transmits.test.ts](<../../apps/cli/src/telemetry/telemetry-preview-never-transmits.test.ts>)

---

[View source](<../../specs/requirements/system/security/telemetry-preview-never-transmits.requirement.spec.md#telemetry-preview-shows-the-payload-without-sending-it>)
