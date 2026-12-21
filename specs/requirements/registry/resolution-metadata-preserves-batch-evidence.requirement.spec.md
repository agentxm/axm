---
type: requirement-spec
id: registry_resolution-metadata-preserves-batch-evidence
verification:
  - name: "Memory checks in resolution-metadata-preserves-batch-evidence.test.ts"
    source: ../../../packages/core/registry-protocol/src/unstable/registry/resolution-metadata-preserves-batch-evidence.test.ts
---

# Resolution metadata keeps batch evidence complete and attributable

## Statement

A Registry batch metadata exchange shall use one unique caller key per bounded request item and exactly one outcome per key regardless of response order, shall distinguish complete metadata from a page requiring continuation, and shall reject a continued page whose revision differs from the request so AXM cannot select from incomplete or mixed evidence.

## Applies to

**Targets:** [Registry Protocol](../../../packages/core/registry-protocol/specs/registry-protocol.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Dependable change process](../../axm.system.spec.md#dependable-change-process)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry/resolution-metadata-preserves-batch-evidence`.

## Evidence

Memory checks using contract, example (per-change).
