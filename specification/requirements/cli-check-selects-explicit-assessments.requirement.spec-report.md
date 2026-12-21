---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/check/selects-explicit-assessments.requirement.spec.md#local-checks-assess-exactly-the-requested-categories"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local checks assess exactly the requested categories

## Statement

A local check shall request compatibility, ownership, lint and convergence by default, accept an explicit nonempty subset of those categories, reject unknown or empty categories, and share duplicate category work without adding unrequested assessments.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/selects-explicit-assessments`.

## Evidence

Memory checks using example (per-change).

The assessment selector is evaluated directly; CLI parsing, workspace observations and actual assessment execution require separate boundary evidence.

## Verification

- [Memory checks in selects-explicit-assessments.test.ts](<../../packages/core/workspace-features/src/inspection/check/selects-explicit-assessments.test.ts>)

---

[View source](<../../specs/requirements/cli/check/selects-explicit-assessments.requirement.spec.md#local-checks-assess-exactly-the-requested-categories>)
