---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/lint/reports-validation-without-mutation.requirement.spec.md#knowledge-lint-reports-source-findings-without-changing-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Knowledge lint reports source findings without changing content

## Statement

When validating installed or explicitly selected authored Knowledge, AXM shall report source-located findings that each name the rule set they check without changing workspace content, returning failure for errors and success for warnings alone. Omitted selection shall validate all installed bundles; an installed name shall select only that bundle, while an authored --path shall select that directory.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/lint/reports-validation-without-mutation`.

- [`apps/cli/src/root/knowledge/json-output.test.ts`](<../../apps/cli/src/root/knowledge/json-output.test.ts>)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

- [`cli/lint/catalog-is-complete`](<cli-lint-catalog-is-complete.requirement.spec-report.md>)

- [`knowledge/inspection/diagnostics-name-their-rule-set`](<knowledge-inspection-diagnostics-name-their-rule-set.requirement.spec-report.md>)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Acceptance platform checks in reports-validation-without-mutation.test.ts](<../../packages/core/workspace-features/src/knowledge-query/lint/reports-validation-without-mutation.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/lint/reports-validation-without-mutation.requirement.spec.md#knowledge-lint-reports-source-findings-without-changing-content>)
