---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-engineering/review-scope.requirement.spec.md#extension-reviews-follow-the-callers-focus-and-available-evidence"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Extension reviews follow the caller's focus and available evidence

## Statement

Agent Extension Engineering review guidance shall preserve the caller's focus, distinguish evidence about a governed artifact from a defect attributable to the reviewed extension, and support choosing and explaining the scope of an open review from the extension's purpose, the change, and the available evidence. An open extension review shall account for README presence and first-use guidance at each independently discoverable extension in scope.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

The reviewer has access to the engineering knowledge bundle.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/review-scope`.

## Evidence

Repository checks using static, review (per-change).

The shipped review guide expresses the decision. The trials recorded at commit b2fb39e26 under skills/axe/evals/2026-11-18 separately exercised open and focused reviews from pack and member entry points.

## Verification

- [Repository checks in agent-extension-engineering-review-scope.test.ts](<../../scripts/agent-extension-engineering-review-scope.test.ts>)

---

[View source](<../../specs/requirements/extension-engineering/review-scope.requirement.spec.md#extension-reviews-follow-the-callers-focus-and-available-evidence>)
