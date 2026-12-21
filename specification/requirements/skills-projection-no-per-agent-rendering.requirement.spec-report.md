---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/skills/projection/no-per-agent-rendering.requirement.spec.md#all-agents-receive-the-same-skill-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# All agents receive the same skill content

## Statement

AXM shall place the selected skill directory unchanged at every applicable agent destination and shall not render or translate its frontmatter, instructions, hooks, tool names, conditional text, or supporting files per agent.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `skills/projection/no-per-agent-rendering`.

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in skill-content-is-agent-independent.test.ts](<../../packages/core/workspace-features/src/sync/skill-content-is-agent-independent.test.ts>)

---

[View source](<../../specs/requirements/skills/projection/no-per-agent-rendering.requirement.spec.md#all-agents-receive-the-same-skill-content>)
