---
type: requirement-spec
id: cli_show_keeps-incomplete-pack-evidence
verification:
  - name: "Platform checks in local-inspection-keeps-incomplete-pack-evidence.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/show/local-inspection-keeps-incomplete-pack-evidence.test.ts
---

# Incomplete Pack observations retain justified local facts

## Statement

When a configured Pack manifest is absent or malformed, local inspection shall retain established identity, declarations, editing authority and accepted facts while reporting incomplete membership and observation coverage.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/show/keeps-incomplete-pack-evidence`.

## Evidence

Platform checks using example (per-change).

Production workspace services observe a damaged authored Pack manifest without acquiring or rewriting content.
