---
type: requirement-spec
id: system_security_telemetry-payloads-respect-data-boundary
quality_attributes: [privacy]
verification:
  - name: "Memory checks in telemetry-payloads-respect-data-boundary.test.ts"
    source: ../../../../apps/cli/src/telemetry/telemetry-payloads-respect-data-boundary.test.ts
---

# Telemetry excludes extension content and secrets

## Statement

Every telemetry event and error report AXM sends shall conform to AgentXM Telemetry Ingest API 0.5.0 and contain only identity, correlation, timing, client, command-observation, eligible public skill coordinates and revisions, finite caller and target agent identities, and allowlisted failure-identity data, excluding extension content, authored instructions and knowledge, credentials, and resolved secret values.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Privacy and consent](../../../axm.system.spec.md#privacy-and-consent)

## Rationale

The user controls which activity leaves the workspace. Even a failure can include private context.

### Origin

Established as `system/security/telemetry-payloads-respect-data-boundary`.

## Evidence

Memory checks using contract, example (per-change).
