---
type: requirement-spec
id: extension-lifecycle_type-family-operation-conformance-is-total
verification:
  - name: "Process checks in source-family-conformance.test.ts"
    source: ../../../packages/core/workspace-features/src/lifecycle/source-family-conformance.test.ts
---

# Every extension type records every source-family lifecycle outcome

## Statement

The lifecycle conformance suite shall execute every extension type by source family by operation cell, shall record supported, unsupported by design, or blocked, and every unsupported cell shall name its design decision.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-lifecycle/type-family-operation-conformance-is-total`.

- [`extension-installability/source-family-policy-is-total`](../extension-installability/source-family-policy-is-total.requirement.spec.md)

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](../extension-discovery/all-manifest-kinds-from-git-and-path.requirement.spec.md)

## Evidence

Process checks using decision-table, invariant (per-change).

The source fixtures are hermetic: Registry is file-backed, Git is a local bare repository, path and workspace are temporary directories, and no network host participates.
