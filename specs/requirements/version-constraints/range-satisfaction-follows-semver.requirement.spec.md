---
type: requirement-spec
id: version-constraints_range-satisfaction-follows-semver
verification:
  - name: "Memory checks in range-satisfaction-follows-semver.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/version-constraints/range-satisfaction-follows-semver.test.ts
---

# A version constraint accepts exactly the versions its semver range allows

## Statement

A version constraint shall be accepted only as a valid semver range and shall match a version exactly when semver allows it, an absent constraint on a Registry version shall admit exactly the versions `*` admits — every stable version and no prerelease — and an exact version shall be accepted only in strict semver form with no leading v, missing part, or leading zero and shall admit only itself.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `version-constraints/range-satisfaction-follows-semver`.

## Evidence

Memory checks using property, decision-table, example (per-change).
