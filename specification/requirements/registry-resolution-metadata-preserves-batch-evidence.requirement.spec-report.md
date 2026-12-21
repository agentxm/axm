---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry/resolution-metadata-preserves-batch-evidence.requirement.spec.md#resolution-metadata-keeps-batch-evidence-complete-and-attributable"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Resolution metadata keeps batch evidence complete and attributable

## Statement

A Registry batch metadata exchange shall use one unique caller key per bounded request item and exactly one outcome per key regardless of response order, shall distinguish complete metadata from a page requiring continuation, and shall reject a continued page whose revision differs from the request so AXM cannot select from incomplete or mixed evidence.

## Applies to

**Targets:** [Registry Protocol](<../components/registry-protocol/registry-protocol.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry/resolution-metadata-preserves-batch-evidence`.

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in resolution-metadata-preserves-batch-evidence.test.ts](<../../packages/core/registry-protocol/src/unstable/registry/resolution-metadata-preserves-batch-evidence.test.ts>)

---

[View source](<../../specs/requirements/registry/resolution-metadata-preserves-batch-evidence.requirement.spec.md#resolution-metadata-keeps-batch-evidence-complete-and-attributable>)
