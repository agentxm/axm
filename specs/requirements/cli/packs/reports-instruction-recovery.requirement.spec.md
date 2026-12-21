---
type: requirement-spec
id: cli_packs_reports-instruction-recovery
verification:
  - name: "Acceptance platform checks in reports-instruction-recovery.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/reports-instruction-recovery.test.ts
  - name: "Additional process checks in pack-instruction-recovery.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/pack-instruction-recovery.e2e.test.ts
---

# Pack projection refusals retain the instruction recovery

## Statement

When Pack installation or update is refused because a required instruction route is not current, AXM shall expose the affected path and the producer's explanation in the ordinary refusal and offer a sync recovery addressed to the selected workspace scope.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/reports-instruction-recovery`.

- [`cli/non-success-results-name-a-fitting-recovery`](../non-success-results-name-a-fitting-recovery.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production Pack planning and failure rendering inspect a missing native alias in a temporary workspace; executing sync and retrying establish that the recovery repairs the refused precondition.

The built CLI must show the producer's path and recovery in both ordinary and machine output; replaying that command must repair the selected user scope and make the refused Pack operation succeed.
