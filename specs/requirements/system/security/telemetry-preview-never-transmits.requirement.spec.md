---
type: requirement-spec
id: system_security_telemetry-preview-never-transmits
verification:
  - name: "Memory checks in telemetry-preview-never-transmits.test.ts"
    source: ../../../../apps/cli/src/telemetry/telemetry-preview-never-transmits.test.ts
---

# Telemetry preview shows the payload without sending it

## Statement

When the operator enables telemetry preview, AXM shall write the exact sanitized wire payload it would otherwise send to the diagnostic channel, shall not transmit it, and shall write nothing when telemetry is off.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Privacy and consent](../../../axm.system.spec.md#privacy-and-consent)

## Rationale

The user controls which activity leaves the workspace. Even a failure can include private context.

### Origin

Established as `system/security/telemetry-preview-never-transmits`.

- [`system/security/telemetry-consent-and-precedence`](telemetry-consent-and-precedence.requirement.spec.md)

- [`system/security/telemetry-payloads-respect-data-boundary`](telemetry-payloads-respect-data-boundary.requirement.spec.md)

## Evidence

Memory checks using example, contract (per-change).
