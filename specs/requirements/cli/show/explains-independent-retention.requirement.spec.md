---
type: requirement-spec
id: cli_show_explains-independent-retention
verification:
  - name: "Platform checks in local-inspection-explains-independent-retention.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/show/local-inspection-explains-independent-retention.test.ts
---

# Local inspection distinguishes desired routes, shared consumers, and accepted records

## Statement

Local inspection shall report every established direct and Pack retention route and shared package consumer independently, without treating an accepted-only record as desired or physically present.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/show/explains-independent-retention`.

## Evidence

Platform checks using example (per-change).

Real workspace readers join isolated authored Pack manifests, declarations and accepted rows; examples observe emitted facts without reconstructing private lock keys.
