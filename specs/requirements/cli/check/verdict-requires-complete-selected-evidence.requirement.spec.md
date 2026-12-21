---
type: requirement-spec
id: cli_check_verdict-requires-complete-selected-evidence
verification:
  - name: "Memory checks in verdict-requires-complete-selected-evidence.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/check/verdict-requires-complete-selected-evidence.test.ts
---

# Check success requires complete evidence for the selected assessments

## Statement

A local check shall succeed only when every explicit request resolves and every requested applicable assessment has complete evidence with no required attention or error finding, treating warnings as failure only under strict mode and excluding unrequested assessments from the verdict.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/verdict-requires-complete-selected-evidence`.

## Evidence

Memory checks using example (per-change).

The command verdict is evaluated from explicit owner evidence; filesystem freshness, assessment correctness and process exit need separate execution bindings.
