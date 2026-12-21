---
generated_by: dotspec
type: system-quality-attribute-spec-report
source: "../../../specs/quality/reliability/reliability.quality-attribute.spec.md#reliability"
---
[AXM](<../../axm.system.spec-report.md>) › [Quality attributes](<../../axm.system.spec-report.md#quality-attributes>)

# Reliability

## Definition

Preserve a usable workspace and report what actually settled after interruption or failure. Background delivery failures must leave the requested operation’s outcome intact.

## Related specifications

**Classifies**

- [Credential updates preserve committed sessions](<../../requirements/cli-auth-persistence-preserves-committed-credentials.requirement.spec-report.md>)
- [Local Registry storage failures remain failures](<../../requirements/registry-local-storage-failures-remain-failures.requirement.spec-report.md>)
- [Local exporter failures cannot change the command outcome](<../../requirements/cli-local-tracing-preserves-outcomes.requirement.spec-report.md>)
- [Local publication coordinates owners and releases cancelled waits](<../../requirements/registry-local-publication-coordinates-owners.requirement.spec-report.md>)
- [Local registry network profiles are explicit and isolated](<../../requirements/tooling-registry-network-profiles.requirement.spec-report.md>)
- [Local trace receipts identify the exact invocation](<../../requirements/cli-local-tracing-identifies-invocations.requirement.spec-report.md>)
- [Telemetry collection or delivery failure is invisible to the operation](<../../requirements/system-reliability-telemetry-failure-never-alters-outcomes.requirement.spec-report.md>)

---

[View source](<../../../specs/quality/reliability/reliability.quality-attribute.spec.md#reliability>)
