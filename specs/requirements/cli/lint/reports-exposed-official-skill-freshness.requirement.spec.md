---
type: requirement-spec
id: cli_lint_reports-exposed-official-skill-freshness
verification:
  - name: "Platform checks in reports-exposed-official-skill-freshness.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/reports-exposed-official-skill-freshness.test.ts
---

# Lint distinguishes exposed official guidance from declared compatibility

## Statement

Lint shall warn once per physical official AXM skill tree with incompatible or missing compatibility metadata actually exposed to configured agents, retaining all discovery paths, readers, known version and ownership evidence. This warning shall neither establish ownership nor change the declared-skill compatibility result. Same-named content from another owner and content not exposed to configured agents shall not trigger it.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-exposed-official-skill-freshness`.

- [`cli/lint/undeclared-official-skill-is-informational`](undeclared-official-skill-is-informational.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production lint observes separate project and user trees with multiple native links and preserves their bytes.
