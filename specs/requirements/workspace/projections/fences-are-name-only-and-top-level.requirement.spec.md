---
type: requirement-spec
id: workspace_projections_fences-are-name-only-and-top-level
verification:
  - name: "Memory checks in region-fences.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/agent-adapters/region-fences.test.ts
---

# Region fences carry only a name and count only at the top level

## Statement

AXM shall delimit a region it writes inside a human-authored file with a fence pair that carries only the region name in the file's native comment syntax, from the closed vocabulary rules, knowledge and instruction-aliases. In Markdown a fence shall count only as a whole line starting at column 0 that is exactly an HTML comment, outside any fenced code block; in hash-comment files only as a whole line starting with '#'. Whitespace inside the comment delimiters shall be tolerated, any other text shall make the line plain text, a fence name outside the vocabulary shall be left untouched, and duplicate, nested, interleaved or unpaired vocabulary fences shall be reported as malformed with the region and the problem.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/projections/fences-are-name-only-and-top-level`.

- [`workspace/projections/native-regions-follow-planned-target`](native-regions-follow-planned-target.requirement.spec.md)

## Evidence

Memory checks using example, decision-table, property (per-change).

Fence recognition is a pure function of file bytes, so the rule is observable without a filesystem.
