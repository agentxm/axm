---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-contracts/publication-policy-has-explicit-selection-fields.requirement.spec.md#publication-policy-distinguishes-inherited-empty-and-explicit-selection"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication policy distinguishes inherited, empty, and explicit selection

## Statement

Extension manifests shall accept ordered include and exclude arrays of single-line Git-style patterns, preserve their order and omitted or empty presence, and reject unrecognized publication fields including the superseded ignore field.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extension-contracts/publication-policy-has-explicit-selection-fields`.

## Evidence

Memory checks using decision-table (per-change).

## Verification

- [Memory checks in publication-policy-has-explicit-selection-fields.test.ts](<../../packages/core/extension-model/src/unstable/extensions/publication-policy-has-explicit-selection-fields.test.ts>)

---

[View source](<../../specs/requirements/extension-contracts/publication-policy-has-explicit-selection-fields.requirement.spec.md#publication-policy-distinguishes-inherited-empty-and-explicit-selection>)
