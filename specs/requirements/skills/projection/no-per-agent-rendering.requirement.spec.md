---
type: requirement-spec
id: skills_projection_no-per-agent-rendering
verification:
  - name: "Platform checks in skill-content-is-agent-independent.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/skill-content-is-agent-independent.test.ts
---

# All agents receive the same skill content

## Statement

AXM shall place the selected skill directory unchanged at every applicable agent destination and shall not render or translate its frontmatter, instructions, hooks, tool names, conditional text, or supporting files per agent.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `skills/projection/no-per-agent-rendering`.

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
