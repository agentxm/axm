---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-installability/source-family-policy-is-total.requirement.spec.md#every-extension-type-decides-installability-for-every-source-family"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every extension type decides installability for every source family

## Statement

Installability by source family shall be a total policy over every extension type, and every extension type shall be installable from Git, registry, path, workspace, and HTTPS archive sources; skill documents and discovery indexes shall remain skill-specific.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-installability/source-family-policy-is-total`.

## Evidence

Memory checks using decision-table (per-change).

## Verification

- [Memory checks in installability-by-source-family-is-total.test.ts](<../../packages/core/extension-model/src/unstable/extensions/installability-by-source-family-is-total.test.ts>)

---

[View source](<../../specs/requirements/extension-installability/source-family-policy-is-total.requirement.spec.md#every-extension-type-decides-installability-for-every-source-family>)
