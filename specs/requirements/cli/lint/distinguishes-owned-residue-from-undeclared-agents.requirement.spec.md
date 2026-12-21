---
type: requirement-spec
id: cli_lint_distinguishes-owned-residue-from-undeclared-agents
verification:
  - name: "Platform checks in distinguishes-owned-residue-from-undeclared-agents.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/distinguishes-owned-residue-from-undeclared-agents.test.ts
---

# Lint distinguishes AXM-owned residue from genuinely undeclared agents

## Statement

When a workspace still contains AXM-owned projections for an agent that is no longer declared, lint shall report that residue as stale projections and shall not report the agent as detected but undeclared.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/distinguishes-owned-residue-from-undeclared-agents`.

## Evidence

Platform checks using example (per-change).

Ownership is decided from the link a real agent directory entry carries into a canonical root, so a real workspace directory is the whole evidence this rule needs.
