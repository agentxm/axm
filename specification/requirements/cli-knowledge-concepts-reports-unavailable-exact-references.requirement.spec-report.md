---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/reports-unavailable-exact-references.requirement.spec.md#exact-retrieval-does-not-substitute-another-concept"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Exact retrieval does not substitute another concept

## Statement

When an exact Knowledge reference is absent from the selected corpus, AXM shall report not found without substituting a similarly named concept.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/reports-unavailable-exact-references`.

- [`apps/cli/src/root/knowledge/concepts/get.ts`](<../../apps/cli/src/root/knowledge/concepts/get.ts>)

- [`apps/cli/src/root/knowledge/concepts/resolve.ts`](<../../apps/cli/src/root/knowledge/concepts/resolve.ts>)

- [`apps/cli/src/root/knowledge/concepts/related.ts`](<../../apps/cli/src/root/knowledge/concepts/related.ts>)

## Evidence

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Platform checks in reports-unavailable-exact-references.test.ts](<../../packages/core/workspace-features/src/knowledge-query/index/reports-unavailable-exact-references.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/reports-unavailable-exact-references.requirement.spec.md#exact-retrieval-does-not-substitute-another-concept>)
