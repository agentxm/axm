---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/check/verdict-requires-complete-selected-evidence.requirement.spec.md#check-success-requires-complete-evidence-for-the-selected-assessments"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Check success requires complete evidence for the selected assessments

## Statement

A local check shall succeed only when every explicit request resolves and every requested applicable assessment has complete evidence with no required attention or error finding, treating warnings as failure only under strict mode and excluding unrequested assessments from the verdict.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/verdict-requires-complete-selected-evidence`.

## Evidence

Memory checks using example (per-change).

The command verdict is evaluated from explicit owner evidence; filesystem freshness, assessment correctness and process exit need separate execution bindings.

## Verification

- [Memory checks in verdict-requires-complete-selected-evidence.test.ts](<../../packages/core/workspace-features/src/inspection/check/verdict-requires-complete-selected-evidence.test.ts>)

---

[View source](<../../specs/requirements/cli/check/verdict-requires-complete-selected-evidence.requirement.spec.md#check-success-requires-complete-evidence-for-the-selected-assessments>)
