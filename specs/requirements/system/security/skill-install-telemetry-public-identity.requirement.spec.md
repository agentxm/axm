---
type: requirement-spec
id: system_security_skill-install-telemetry-public-identity
quality_attributes: [privacy]
verification:
  - name: "Memory checks in skill-install-telemetry.test.ts"
    source: ../../../../apps/cli/src/telemetry/skill-install-telemetry.test.ts
---

# Skill install telemetry identifies only currently public sources

## Statement

Skill installation telemetry shall report stable public source coordinates separately from immutable revision, with finite caller and verified target agents; Registry evidence must be current and production-owned, GitHub evidence must be an unauthenticated fixed-origin public response memoized only within the invocation, and absent consent or evidence shall omit the observation without changing installation outcomes or starting preview visibility probes.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Privacy and consent](../../../axm.system.spec.md#privacy-and-consent)

## Rationale

The user controls which activity leaves the workspace. Even a failure can include private context.

### Origin

Established as `system/security/skill-install-telemetry-public-identity`.

- [`system/security/telemetry-consent-and-precedence`](telemetry-consent-and-precedence.requirement.spec.md)

## Evidence

Memory checks using contract, decision-table, example (per-change).
