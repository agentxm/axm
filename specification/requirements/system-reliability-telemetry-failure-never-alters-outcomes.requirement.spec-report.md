---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/reliability/telemetry-failure-never-alters-outcomes.requirement.spec.md#telemetry-collection-or-delivery-failure-is-invisible-to-the-operation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Telemetry collection or delivery failure is invisible to the operation

## Statement

When telemetry collection or delivery fails for any reason, the requested operation shall complete with the outcome it would have had without telemetry, and the failure shall neither fail nor alter that operation.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `system/reliability/telemetry-failure-never-alters-outcomes`.

- Supersedes `system/security/telemetry-failure-never-alters-outcomes`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in telemetry-failure-never-alters-outcomes.test.ts](<../../apps/cli/src/cli-runtime/telemetry-failure-never-alters-outcomes.test.ts>)

## Related specifications

**Quality attribute**

- [Reliability](<../quality/reliability/reliability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/system/reliability/telemetry-failure-never-alters-outcomes.requirement.spec.md#telemetry-collection-or-delivery-failure-is-invisible-to-the-operation>)
