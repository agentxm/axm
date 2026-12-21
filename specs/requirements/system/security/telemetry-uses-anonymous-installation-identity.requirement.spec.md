---
type: requirement-spec
id: system_security_telemetry-uses-anonymous-installation-identity
quality_attributes: [privacy]
verification:
  - name: "Platform checks in telemetry-uses-anonymous-installation-identity.test.ts"
    source: ../../../../apps/cli/src/telemetry/telemetry-uses-anonymous-installation-identity.test.ts
---

# Enabled telemetry uses random installation identity

## Statement

When telemetry is enabled, AXM shall use a persisted random installation identity rather than a machine-derived identity, mark usage events anonymous, assign each usage event and error report a fresh retry-stable event identity, create no telemetry identity while collection is disabled, and, when identity storage is unavailable, send an eligible error report without an installation identity, skip usage events that require one, and never substitute a shared fallback identity.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Privacy and consent](../../../axm.system.spec.md#privacy-and-consent)

## Rationale

The user controls which activity leaves the workspace. Even a failure can include private context.

### Origin

Established as `system/security/telemetry-uses-anonymous-installation-identity`.

## Evidence

Platform checks using example (per-change).

Separate reporter invocations persist and reuse installation identity in a native temporary home; a controlled HTTP port records the resulting anonymous events.
