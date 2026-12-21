---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/version-constraints/range-satisfaction-follows-semver.requirement.spec.md#a-version-constraint-accepts-exactly-the-versions-its-semver-range-allows"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A version constraint accepts exactly the versions its semver range allows

## Statement

A version constraint shall be accepted only as a valid semver range and shall match a version exactly when semver allows it, an absent constraint on a Registry version shall admit exactly the versions `*` admits — every stable version and no prerelease — and an exact version shall be accepted only in strict semver form with no leading v, missing part, or leading zero and shall admit only itself.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `version-constraints/range-satisfaction-follows-semver`.

## Evidence

Memory checks using property, decision-table, example (per-change).

## Verification

- [Memory checks in range-satisfaction-follows-semver.test.ts](<../../packages/core/extension-model/src/unstable/version-constraints/range-satisfaction-follows-semver.test.ts>)

---

[View source](<../../specs/requirements/version-constraints/range-satisfaction-follows-semver.requirement.spec.md#a-version-constraint-accepts-exactly-the-versions-its-semver-range-allows>)
