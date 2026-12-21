---
type: requirement-spec
id: registry_exact-content-preserves-authority
verification:
  - name: "Memory checks in exact-content-preserves-authority.test.ts"
    source: ../../../packages/core/registry-protocol/src/unstable/registry/exact-content-preserves-authority.test.ts
---

# Exact content admission binds each allowance to the submitted content

## Statement

AXM shall accept an exact-content admission response only when every submitted caller key has exactly one outcome and every allowance echoes the submitted extension identity, publisher binding, version, and integrity, without treating selection evidence or a validity interval as content authorization.

## Applies to

**Targets:** [Registry Protocol](../../../packages/core/registry-protocol/specs/registry-protocol.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry/exact-content-preserves-authority`.

## Evidence

Memory checks using contract, example (per-change).
