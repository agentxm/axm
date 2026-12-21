---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/capabilities/reports-current-corpus-identity.requirement.spec.md#capabilities-identify-a-captured-corpus-and-refuse-unavailable-sources"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Capabilities identify a captured corpus and refuse unavailable sources

## Statement

When reporting Knowledge discovery capabilities, AXM shall return current counts and a fingerprint from a ready captured corpus without health or readiness fields, and shall refuse changing or unavailable source capture with the same actionable outcomes as the sibling discovery operations.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/capabilities/reports-current-corpus-identity`.

- [`packages/core/workspace-features/src/knowledge-query/corpus/corpus-capabilities.ts`](<../../packages/core/workspace-features/src/knowledge-query/corpus/corpus-capabilities.ts>)

- [`apps/cli/src/root/knowledge/json-output.test.ts`](<../../apps/cli/src/root/knowledge/json-output.test.ts>)
- Supersedes `cli/knowledge/concepts/status/reports-current-corpus-health`.

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Acceptance platform checks in reports-current-corpus-identity.test.ts](<../../packages/core/workspace-features/src/knowledge-query/capabilities/reports-current-corpus-identity.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/capabilities/reports-current-corpus-identity.requirement.spec.md#capabilities-identify-a-captured-corpus-and-refuse-unavailable-sources>)
