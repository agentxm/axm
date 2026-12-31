---
type: requirement-spec
id: cli_operation-review-reports-proposals
verification:
  - name: "Memory checks in operation-review-reports-proposals.test.ts"
    source: ../../../apps/cli/src/operation-review-reports-proposals.test.ts
---

# Preview and approval report the proposed changes and their limits

## Statement

Human review before approval and in preview shall count only proposed material changes to eligible units, identify unknown, skipped, inapplicable and blocked work distinctly, and limit claims about unchanged resolutions to the evidence available. Preview and successful application shall identify each changed extension in the same order with its action, known version transition and applicable destination.

Approval shall preserve every proposed unit, actionable risk and unavailable destination even in quiet output. A confirmation alone shall not enable verbose diagnostics about potential readers or routine agent output.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/operation-review-reports-proposals`.

## Evidence

Memory checks using example, decision-table (per-change).

Review and completion render the operation units directly. The resulting text exposes the counts, labels and reasons a person sees.
