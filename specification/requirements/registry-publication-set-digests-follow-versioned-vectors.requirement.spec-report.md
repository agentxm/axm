---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry/publication-set-digests-follow-versioned-vectors.requirement.spec.md#publication-set-digests-follow-versioned-conformance-vectors"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication-set digests follow versioned conformance vectors

## Statement

Publication descriptor and set digests shall match the byte-vendorable vectors published by the Registry protocol package regardless of input object-key, candidate, or pack-dependency order; absent optional fields shall be omitted and null optional fields rejected before hashing; and a digest algorithm change shall use a new contract identifier and vector format.

## Applies to

**Targets:** [Registry Protocol](<../components/registry-protocol/registry-protocol.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry/publication-set-digests-follow-versioned-vectors`.

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in publication-set-digests-follow-versioned-vectors.test.ts](<../../packages/core/registry-protocol/src/unstable/registry/publication-set-digests-follow-versioned-vectors.test.ts>)

---

[View source](<../../specs/requirements/registry/publication-set-digests-follow-versioned-vectors.requirement.spec.md#publication-set-digests-follow-versioned-conformance-vectors>)
