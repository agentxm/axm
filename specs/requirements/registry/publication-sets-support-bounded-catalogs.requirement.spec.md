---
type: requirement-spec
id: registry_publication-sets-support-bounded-catalogs
verification:
  - name: "Memory checks in publication-sets-support-bounded-catalogs.test.ts"
    source: ../../../packages/core/registry-protocol/src/unstable/registry/publication-sets-support-bounded-catalogs.test.ts
---

# Publication sets support bounded catalogs of up to 200 candidates

## Statement

AXM shall accept publication-set-v2 descriptor sets containing up to 200 distinct valid candidates and validate their complete digest-bound admission responses; it shall reject sets containing more than 200 candidates before accepting admission evidence.

## Applies to

**Targets:** [Registry Protocol](../../../packages/core/registry-protocol/specs/registry-protocol.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Dependable change process](../../axm.system.spec.md#dependable-change-process)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry/publication-sets-support-bounded-catalogs`.

## Evidence

Memory checks using contract, example (per-change).
