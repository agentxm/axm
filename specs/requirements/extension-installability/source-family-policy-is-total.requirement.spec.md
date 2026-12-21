---
type: requirement-spec
id: extension-installability_source-family-policy-is-total
verification:
  - name: "Memory checks in installability-by-source-family-is-total.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/extensions/installability-by-source-family-is-total.test.ts
---

# Every extension type decides installability for every source family

## Statement

Installability by source family shall be a total policy over every extension type, and every extension type shall be installable from Git, registry, path, workspace, and HTTPS archive sources; skill documents and discovery indexes shall remain skill-specific.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-installability/source-family-policy-is-total`.

## Evidence

Memory checks using decision-table (per-change).
