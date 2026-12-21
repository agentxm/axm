---
type: requirement-spec
id: registry-client_discovery-respects-request-limits
verification:
  - name: "Memory checks in discovery-respects-request-limits.test.ts"
    source: ../../../packages/supporting/registry-client/src/discovery-respects-request-limits.test.ts
---

# Large workspace discovery respects the Registry request contract

## Statement

AXM shall divide package discovery into requests within the Registry's package, declared-extension, and encoded JSON byte limits, preserve each package's complete normalized declarations and version ranges, refuse a package that cannot fit alone before sending any request, and return all results in input order only when every request succeeds.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/discovery-respects-request-limits`.

- [`packages/supporting/registry-client/specs/registry-openapi.json`](../../../packages/supporting/registry-client/specs/registry-openapi.json)

## Evidence

Memory checks using contract, example (per-change).

Recorded HTTP bytes and responses expose all request bounds, package integrity, ordering, and partial-failure handling through the public client factory.
