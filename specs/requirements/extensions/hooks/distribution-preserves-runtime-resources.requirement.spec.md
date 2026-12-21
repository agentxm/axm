---
type: requirement-spec
id: extensions_hooks_distribution-preserves-runtime-resources
verification:
  - name: "Memory checks in filtered-package-validation.test.ts"
    source: ../../../../packages/core/extension-content/src/packaging/filtered-package-validation.test.ts
---

# Distributed Hook extensions preserve all runtime resources

## Statement

Filtering a Hook archive shall preserve every declared implementation entrypoint and shared asset, including unselected variants. Author-only fixture inputs and expectations may be omitted without preventing installation or native activation.

## Applies to

**Targets:** [Extension Content](../../../../packages/core/extension-content/specs/extension-content.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extensions/hooks/distribution-preserves-runtime-resources`.

## Evidence

Memory checks using example, decision-table (per-change).
