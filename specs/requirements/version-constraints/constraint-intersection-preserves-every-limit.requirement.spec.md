---
type: requirement-spec
id: version-constraints_constraint-intersection-preserves-every-limit
verification:
  - name: "Memory checks in constraint-intersection-preserves-every-limit.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/version-constraints/constraint-intersection-preserves-every-limit.test.ts
---

# Combining version constraints keeps every contributor's limits or reports the combination unsatisfiable

## Statement

When version constraints from several contributors are combined, the combined constraint shall accept a version exactly when every contributor accepts it, and a combination that no version satisfies or that includes an invalid contributor shall be reported as unsatisfiable.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `version-constraints/constraint-intersection-preserves-every-limit`.

## Evidence

Memory checks using property, example (per-change).
