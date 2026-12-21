---
type: requirement-spec
id: extension-contracts_publication-policy-has-explicit-selection-fields
verification:
  - name: "Memory checks in publication-policy-has-explicit-selection-fields.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/extensions/publication-policy-has-explicit-selection-fields.test.ts
---

# Publication policy distinguishes inherited, empty, and explicit selection

## Statement

Extension manifests shall accept ordered include and exclude arrays of single-line Git-style patterns, preserve their order and omitted or empty presence, and reject unrecognized publication fields including the superseded ignore field.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extension-contracts/publication-policy-has-explicit-selection-fields`.

## Evidence

Memory checks using decision-table (per-change).
