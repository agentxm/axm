---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-lifecycle/type-family-operation-conformance-is-total.requirement.spec.md#every-extension-type-records-every-source-family-lifecycle-outcome"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every extension type records every source-family lifecycle outcome

## Statement

The lifecycle conformance suite shall execute every extension type by source family by operation cell, shall record supported, unsupported by design, or blocked, and every unsupported cell shall name its design decision.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-lifecycle/type-family-operation-conformance-is-total`.

- [`extension-installability/source-family-policy-is-total`](<extension-installability-source-family-policy-is-total.requirement.spec-report.md>)

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](<extension-discovery-all-manifest-kinds-from-git-and-path.requirement.spec-report.md>)

## Evidence

Process checks using decision-table, invariant (per-change).

The source fixtures are hermetic: Registry is file-backed, Git is a local bare repository, path and workspace are temporary directories, and no network host participates.

## Verification

- [Process checks in source-family-conformance.test.ts](<../../packages/core/workspace-features/src/lifecycle/source-family-conformance.test.ts>)

---

[View source](<../../specs/requirements/extension-lifecycle/type-family-operation-conformance-is-total.requirement.spec.md#every-extension-type-records-every-source-family-lifecycle-outcome>)
