---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/knowledge/inspection/titles-prefer-frontmatter.requirement.spec.md#concept-titles-prefer-the-authored-frontmatter-title"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Concept titles prefer the authored frontmatter title

## Statement

When inspecting a Knowledge document, AXM shall take its display title from a non-empty frontmatter title, else its first level-one heading outside code, else its concept ID, and shall report a missing title only when the document has neither a frontmatter title nor a level-one heading.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

OKF 0.2 §4.1 names frontmatter title as the display name and lets consumers derive one when it is omitted.

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `knowledge/inspection/titles-prefer-frontmatter`.

- [`agent_extensions/registry.agentxm.ai/@craigsmitham/skills/okf/src/references/SPEC.md`](<../../agent_extensions/registry.agentxm.ai/@craigsmitham/skills/okf/src/references/SPEC.md>)

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

## Evidence

Memory checks using decision-table (per-change).

## Verification

- [Memory checks in titles-prefer-frontmatter.test.ts](<../../packages/core/extension-content/src/knowledge/titles-prefer-frontmatter.test.ts>)

---

[View source](<../../specs/requirements/knowledge/inspection/titles-prefer-frontmatter.requirement.spec.md#concept-titles-prefer-the-authored-frontmatter-title>)
