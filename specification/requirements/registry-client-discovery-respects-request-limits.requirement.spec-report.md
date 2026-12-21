---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry-client/discovery-respects-request-limits.requirement.spec.md#large-workspace-discovery-respects-the-registry-request-contract"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Large workspace discovery respects the Registry request contract

## Statement

AXM shall divide package discovery into requests within the Registry's package, declared-extension, and encoded JSON byte limits, preserve each package's complete normalized declarations and version ranges, refuse a package that cannot fit alone before sending any request, and return all results in input order only when every request succeeds.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/discovery-respects-request-limits`.

- [`packages/supporting/registry-client/specs/registry-openapi.json`](<../../packages/supporting/registry-client/specs/registry-openapi.json>)

## Evidence

Memory checks using contract, example (per-change).

Recorded HTTP bytes and responses expose all request bounds, package integrity, ordering, and partial-failure handling through the public client factory.

## Verification

- [Memory checks in discovery-respects-request-limits.test.ts](<../../packages/supporting/registry-client/src/discovery-respects-request-limits.test.ts>)

---

[View source](<../../specs/requirements/registry-client/discovery-respects-request-limits.requirement.spec.md#large-workspace-discovery-respects-the-registry-request-contract>)
