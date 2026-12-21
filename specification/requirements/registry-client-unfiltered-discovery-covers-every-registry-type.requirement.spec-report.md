---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry-client/unfiltered-discovery-covers-every-registry-type.requirement.spec.md#discovery-without-a-type-filter-covers-every-registry-extension-type"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Discovery without a type filter covers every Registry extension type

## Statement

AXM shall treat an extension discovery request that names no extension type as a request for every extension type a Registry holds, on both the file and HTTP Registry transports.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/unfiltered-discovery-covers-every-registry-type`.

- [`packages/supporting/registry-client/specs/registry-openapi.json`](<../../packages/supporting/registry-client/specs/registry-openapi.json>)

## Evidence

Memory checks using example, contract (per-change).

A recorded directory tree and recorded HTTP requests expose which extension types each transport reads through the public client factory; no native file or network state is observed.

## Verification

- [Memory checks in unfiltered-discovery-covers-every-registry-type.test.ts](<../../packages/supporting/registry-client/src/unfiltered-discovery-covers-every-registry-type.test.ts>)

---

[View source](<../../specs/requirements/registry-client/unfiltered-discovery-covers-every-registry-type.requirement.spec.md#discovery-without-a-type-filter-covers-every-registry-extension-type>)
