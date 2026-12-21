---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/version-constraints/constraint-intersection-preserves-every-limit.requirement.spec.md#combining-version-constraints-keeps-every-contributors-limits-or-reports-the-combination-unsatisfiable"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Combining version constraints keeps every contributor's limits or reports the combination unsatisfiable

## Statement

When version constraints from several contributors are combined, the combined constraint shall accept a version exactly when every contributor accepts it, and a combination that no version satisfies or that includes an invalid contributor shall be reported as unsatisfiable.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `version-constraints/constraint-intersection-preserves-every-limit`.

## Evidence

Memory checks using property, example (per-change).

## Verification

- [Memory checks in constraint-intersection-preserves-every-limit.test.ts](<../../packages/core/extension-model/src/unstable/version-constraints/constraint-intersection-preserves-every-limit.test.ts>)

---

[View source](<../../specs/requirements/version-constraints/constraint-intersection-preserves-every-limit.requirement.spec.md#combining-version-constraints-keeps-every-contributors-limits-or-reports-the-combination-unsatisfiable>)
