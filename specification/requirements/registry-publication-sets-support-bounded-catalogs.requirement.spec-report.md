---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry/publication-sets-support-bounded-catalogs.requirement.spec.md#publication-sets-support-bounded-catalogs-of-up-to-200-candidates"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication sets support bounded catalogs of up to 200 candidates

## Statement

AXM shall accept publication-set-v2 descriptor sets containing up to 200 distinct valid candidates and validate their complete digest-bound admission responses; it shall reject sets containing more than 200 candidates before accepting admission evidence.

## Applies to

**Targets:** [Registry Protocol](<../components/registry-protocol/registry-protocol.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry/publication-sets-support-bounded-catalogs`.

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in publication-sets-support-bounded-catalogs.test.ts](<../../packages/core/registry-protocol/src/unstable/registry/publication-sets-support-bounded-catalogs.test.ts>)

---

[View source](<../../specs/requirements/registry/publication-sets-support-bounded-catalogs.requirement.spec.md#publication-sets-support-bounded-catalogs-of-up-to-200-candidates>)
