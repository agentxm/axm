---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extensions/hooks/distribution-preserves-runtime-resources.requirement.spec.md#distributed-hook-extensions-preserve-all-runtime-resources"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Distributed Hook extensions preserve all runtime resources

## Statement

Filtering a Hook archive shall preserve every declared implementation entrypoint and shared asset, including unselected variants. Author-only fixture inputs and expectations may be omitted without preventing installation or native activation.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extensions/hooks/distribution-preserves-runtime-resources`.

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in filtered-package-validation.test.ts](<../../packages/core/extension-content/src/packaging/filtered-package-validation.test.ts>)

---

[View source](<../../specs/requirements/extensions/hooks/distribution-preserves-runtime-resources.requirement.spec.md#distributed-hook-extensions-preserve-all-runtime-resources>)
