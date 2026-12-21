---
type: requirement-spec
id: cli_knowledge_concepts_renders-authored-text-safely
verification:
  - name: "Platform checks in renders-authored-text-safely.test.ts"
    source: ../../../../../apps/cli/src/root/knowledge/concepts/renders-authored-text-safely.test.ts
---

# Human discovery output preserves text without terminal control

## Statement

When rendering bundle-authored Knowledge text for a person, AXM shall preserve ordinary text and line structure while displaying terminal-control and bidirectional-control characters as inert escapes. Related results shall retain their concept references at narrow widths. Paged queries shall report the visible and total counts and offer the next page with the same criteria in verbose output.

## Applies to

**Targets:** [AXM CLI](../../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/renders-authored-text-safely`.

- [`apps/cli/src/root/knowledge/concepts/terminal-text.ts`](../../../../../apps/cli/src/root/knowledge/concepts/terminal-text.ts)

- `apps/cli/src/root/knowledge/concepts/terminal-text.test.ts`

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
