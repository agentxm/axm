---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/typed-shows/use-shared-agent-outcomes.requirement.spec.md#typed-inspection-reports-the-shared-agent-output-status-contract"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Typed inspection reports the shared agent output status contract

## Statement

Every typed show result shall report each subject's agent output statuses in a common collection, supplying extension type and name once through the enclosing subject identity while retaining agent identity, lifecycle outcome, bounded reason code, and optional inspection detail. Native evidence and reader declarations shall resolve through the document's result-local tables. Per-agent rows shall omit repeated extension identity and the superseded agent and status representation.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/typed-shows/use-shared-agent-outcomes`.

## Evidence

Platform checks using decision-table, contract (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in typed-shows-use-shared-agent-outcomes.test.ts](<../../packages/core/workspace-features/src/inspection/typed-shows-use-shared-agent-outcomes.test.ts>)

---

[View source](<../../specs/requirements/cli/typed-shows/use-shared-agent-outcomes.requirement.spec.md#typed-inspection-reports-the-shared-agent-output-status-contract>)
