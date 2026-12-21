---
type: requirement-spec
id: registry_publication-set-digests-follow-versioned-vectors
verification:
  - name: "Memory checks in publication-set-digests-follow-versioned-vectors.test.ts"
    source: ../../../packages/core/registry-protocol/src/unstable/registry/publication-set-digests-follow-versioned-vectors.test.ts
---

# Publication-set digests follow versioned conformance vectors

## Statement

Publication descriptor and set digests shall match the byte-vendorable vectors published by the Registry protocol package regardless of input object-key, candidate, or pack-dependency order; absent optional fields shall be omitted and null optional fields rejected before hashing; and a digest algorithm change shall use a new contract identifier and vector format.

## Applies to

**Targets:** [Registry Protocol](../../../packages/core/registry-protocol/specs/registry-protocol.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Dependable change process](../../axm.system.spec.md#dependable-change-process)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry/publication-set-digests-follow-versioned-vectors`.

## Evidence

Memory checks using contract, example (per-change).
