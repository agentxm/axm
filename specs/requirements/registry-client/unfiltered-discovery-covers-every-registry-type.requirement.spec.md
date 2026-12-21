---
type: requirement-spec
id: registry-client_unfiltered-discovery-covers-every-registry-type
verification:
  - name: "Memory checks in unfiltered-discovery-covers-every-registry-type.test.ts"
    source: ../../../packages/supporting/registry-client/src/unfiltered-discovery-covers-every-registry-type.test.ts
---

# Discovery without a type filter covers every Registry extension type

## Statement

AXM shall treat an extension discovery request that names no extension type as a request for every extension type a Registry holds, on both the file and HTTP Registry transports.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/unfiltered-discovery-covers-every-registry-type`.

- [`packages/supporting/registry-client/specs/registry-openapi.json`](../../../packages/supporting/registry-client/specs/registry-openapi.json)

## Evidence

Memory checks using example, contract (per-change).

A recorded directory tree and recorded HTTP requests expose which extension types each transport reads through the public client factory; no native file or network state is observed.
