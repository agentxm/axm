---
type: requirement-spec
id: knowledge_inspection_titles-prefer-frontmatter
verification:
  - name: "Memory checks in titles-prefer-frontmatter.test.ts"
    source: ../../../../packages/core/extension-content/src/knowledge/titles-prefer-frontmatter.test.ts
---

# Concept titles prefer the authored frontmatter title

## Statement

When inspecting a Knowledge document, AXM shall take its display title from a non-empty frontmatter title, else its first level-one heading outside code, else its concept ID, and shall report a missing title only when the document has neither a frontmatter title nor a level-one heading.

## Applies to

**Targets:** [Extension Content](../../../../packages/core/extension-content/specs/extension-content.component.spec.md)

OKF 0.2 §4.1 names frontmatter title as the display name and lets consumers derive one when it is omitted.

## Supports

- [Knowledge access](../../../axm.system.spec.md#knowledge-access)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `knowledge/inspection/titles-prefer-frontmatter`.

- [`agent_extensions/registry.agentxm.ai/@craigsmitham/skills/okf/src/references/SPEC.md`](../../../../agent_extensions/registry.agentxm.ai/@craigsmitham/skills/okf/src/references/SPEC.md)

- [`apps/cli/help/topics/knowledge.md`](../../../../apps/cli/help/topics/knowledge.md)

## Evidence

Memory checks using decision-table (per-change).
