---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/security/skill-install-telemetry-public-identity.requirement.spec.md#skill-install-telemetry-identifies-only-currently-public-sources"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Skill install telemetry identifies only currently public sources

## Statement

Skill installation telemetry shall report stable public source coordinates separately from immutable revision, with finite caller and verified target agents; Registry evidence must be current and production-owned, GitHub evidence must be an unauthenticated fixed-origin public response memoized only within the invocation, and absent consent or evidence shall omit the observation without changing installation outcomes or starting preview visibility probes.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)

## Rationale

The user controls which activity leaves the workspace. Even a failure can include private context.

### Origin

Established as `system/security/skill-install-telemetry-public-identity`.

- [`system/security/telemetry-consent-and-precedence`](<system-security-telemetry-consent-and-precedence.requirement.spec-report.md>)

## Evidence

Memory checks using contract, decision-table, example (per-change).

## Verification

- [Memory checks in skill-install-telemetry.test.ts](<../../apps/cli/src/telemetry/skill-install-telemetry.test.ts>)

## Related specifications

**Quality attribute**

- [Privacy](<../quality/privacy/privacy.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/system/security/skill-install-telemetry-public-identity.requirement.spec.md#skill-install-telemetry-identifies-only-currently-public-sources>)
