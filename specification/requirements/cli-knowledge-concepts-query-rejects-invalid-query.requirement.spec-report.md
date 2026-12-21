---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/query/rejects-invalid-query.requirement.spec.md#invalid-search-expressions-fail-validation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Invalid search expressions fail validation

## Statement

When a Knowledge search expression is empty, has no searchable tokens, or contains an invalid phrase or literal, AXM shall reject it as a validation failure.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/rejects-invalid-query`.

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)
- Supersedes `cli/knowledge/concepts/search/rejects-invalid-query`.

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Memory checks using example (per-change).

## Verification

- [Acceptance memory checks in rejects-invalid-query.test.ts](<../../packages/core/workspace-features/src/knowledge-query/query/rejects-invalid-query.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/query/rejects-invalid-query.requirement.spec.md#invalid-search-expressions-fail-validation>)
