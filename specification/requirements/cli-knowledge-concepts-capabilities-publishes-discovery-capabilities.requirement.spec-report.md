---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/capabilities/publishes-discovery-capabilities.requirement.spec.md#discovery-capabilities-describe-the-supported-query-contract"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Discovery capabilities describe the supported query contract

## Statement

When reporting Knowledge discovery capabilities, AXM shall identify its query grammar, supported operations and fields, output contract, cursor validity, and output limits consistently with the discovery commands.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/capabilities/publishes-discovery-capabilities`.

- [`packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`](<../../packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts>)

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)
- Supersedes `cli/knowledge/concepts/status/publishes-discovery-capabilities`.

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Acceptance platform checks in publishes-discovery-capabilities.test.ts](<../../packages/core/workspace-features/src/knowledge-query/capabilities/publishes-discovery-capabilities.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/capabilities/publishes-discovery-capabilities.requirement.spec.md#discovery-capabilities-describe-the-supported-query-contract>)
