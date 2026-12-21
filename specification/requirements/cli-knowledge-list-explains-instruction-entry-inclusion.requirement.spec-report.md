---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/list/explains-instruction-entry-inclusion.requirement.spec.md#knowledge-list-explains-instruction-entry-inclusion"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Knowledge list explains instruction entry inclusion

## Statement

When listing an installed or explicitly disabled Knowledge bundle, AXM shall report whether its entry is included in agent instructions and the effective reason for that decision, distinguishing a workspace that never chose whether to manage instruction files from one that disabled them.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/list/explains-instruction-entry-inclusion`.

- [`packages/core/workspace-features/src/inspection/inventory-document.ts`](<../../packages/core/workspace-features/src/inspection/inventory-document.ts>)

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

- `packages/core/workspace-kernel/src/projection/knowledge/instruction-entry.test.ts`

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Acceptance platform checks in explains-instruction-entry-inclusion.test.ts](<../../packages/core/workspace-features/src/inspection/knowledge/explains-instruction-entry-inclusion.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/list/explains-instruction-entry-inclusion.requirement.spec.md#knowledge-list-explains-instruction-entry-inclusion>)
