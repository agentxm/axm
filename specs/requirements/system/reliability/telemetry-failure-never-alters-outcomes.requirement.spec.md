---
type: requirement-spec
id: system_reliability_telemetry-failure-never-alters-outcomes
quality_attributes: [reliability]
verification:
  - name: "Memory checks in telemetry-failure-never-alters-outcomes.test.ts"
    source: ../../../../apps/cli/src/cli-runtime/telemetry-failure-never-alters-outcomes.test.ts
---

# Telemetry collection or delivery failure is invisible to the operation

## Statement

When telemetry collection or delivery fails for any reason, the requested operation shall complete with the outcome it would have had without telemetry, and the failure shall neither fail nor alter that operation.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Privacy and consent](../../../axm.system.spec.md#privacy-and-consent)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `system/reliability/telemetry-failure-never-alters-outcomes`.

- Supersedes `system/security/telemetry-failure-never-alters-outcomes`.

## Evidence

Memory checks using example (per-change).
