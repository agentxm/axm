---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/operation-review-reports-proposals.requirement.spec.md#preview-and-approval-report-the-proposed-changes-and-their-limits"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Preview and approval report the proposed changes and their limits

## Statement

Human review before approval and in preview shall count only proposed material changes to eligible units, identify unknown, skipped, inapplicable and blocked work distinctly, and limit claims about unchanged resolutions to the evidence available. Preview and successful application shall identify each changed extension in the same order with its action, known version transition and applicable destination.

Approval shall preserve every proposed unit, actionable risk and unavailable destination even in quiet output. A confirmation alone shall not enable verbose diagnostics about potential readers or routine agent output.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/operation-review-reports-proposals`.

## Evidence

Memory checks using example, decision-table (per-change).

Review and completion render the operation units directly. The resulting text exposes the counts, labels and reasons a person sees.

## Verification

- [Memory checks in operation-review-reports-proposals.test.ts](<../../apps/cli/src/operation-review-reports-proposals.test.ts>)

---

[View source](<../../specs/requirements/cli/operation-review-reports-proposals.requirement.spec.md#preview-and-approval-report-the-proposed-changes-and-their-limits>)
