---
type: requirement-spec
id: cli_knowledge_lint_reports-validation-without-mutation
verification:
  - name: "Acceptance platform checks in reports-validation-without-mutation.test.ts"
    source: ../../../../../packages/core/workspace-features/src/knowledge-query/lint/reports-validation-without-mutation.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Knowledge lint reports source findings without changing content

## Statement

When validating installed or explicitly selected authored Knowledge, AXM shall report source-located findings that each name the rule set they check without changing workspace content, returning failure for errors and success for warnings alone. Omitted selection shall validate all installed bundles; an installed name shall select only that bundle, while an authored --path shall select that directory.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/lint/reports-validation-without-mutation`.

- [`apps/cli/src/root/knowledge/json-output.test.ts`](../../../../../apps/cli/src/root/knowledge/json-output.test.ts)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts)

- [`cli/lint/catalog-is-complete`](../../lint/catalog-is-complete.requirement.spec.md)

- [`knowledge/inspection/diagnostics-name-their-rule-set`](../../../knowledge/inspection/diagnostics-name-their-rule-set.requirement.spec.md)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
