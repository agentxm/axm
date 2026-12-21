---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/security/telemetry-payloads-respect-data-boundary.requirement.spec.md#telemetry-excludes-extension-content-and-secrets"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Telemetry excludes extension content and secrets

## Statement

Every telemetry event and error report AXM sends shall conform to AgentXM Telemetry Ingest API 0.5.0 and contain only identity, correlation, timing, client, command-observation, eligible public skill coordinates and revisions, finite caller and target agent identities, and allowlisted failure-identity data, excluding extension content, authored instructions and knowledge, credentials, and resolved secret values.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)

## Rationale

The user controls which activity leaves the workspace. Even a failure can include private context.

### Origin

Established as `system/security/telemetry-payloads-respect-data-boundary`.

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in telemetry-payloads-respect-data-boundary.test.ts](<../../apps/cli/src/telemetry/telemetry-payloads-respect-data-boundary.test.ts>)

## Related specifications

**Quality attribute**

- [Privacy](<../quality/privacy/privacy.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/system/security/telemetry-payloads-respect-data-boundary.requirement.spec.md#telemetry-excludes-extension-content-and-secrets>)
