---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/distinguishes-owned-residue-from-undeclared-agents.requirement.spec.md#lint-distinguishes-axm-owned-residue-from-genuinely-undeclared-agents"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint distinguishes AXM-owned residue from genuinely undeclared agents

## Statement

When a workspace still contains AXM-owned projections for an agent that is no longer declared, lint shall report that residue as stale projections and shall not report the agent as detected but undeclared.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/distinguishes-owned-residue-from-undeclared-agents`.

## Evidence

Platform checks using example (per-change).

Ownership is decided from the link a real agent directory entry carries into a canonical root, so a real workspace directory is the whole evidence this rule needs.

## Verification

- [Platform checks in distinguishes-owned-residue-from-undeclared-agents.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/distinguishes-owned-residue-from-undeclared-agents.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/distinguishes-owned-residue-from-undeclared-agents.requirement.spec.md#lint-distinguishes-axm-owned-residue-from-genuinely-undeclared-agents>)
