---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/show/preserves-request-outcomes.requirement.spec.md#local-inspection-preserves-each-exact-request-and-deduplicates-subjects"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local inspection preserves each exact request and deduplicates subjects

## Statement

AXM shall resolve exact local inspection requests only in the selected scope and types, retain successful answers and each unresolved request in input order, and inspect repeated matching subjects once. An identifiable local declaration whose source authority is unresolved shall remain inspectable with unknown editing authority and no invented edit address. Per-agent facts inherit the enclosing subject's type and local name without repeating them; configuration, managed output, readiness and runtime evidence remain explicit.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/show/preserves-request-outcomes`.

## Evidence

Platform checks using example (per-change).

Production workspace queries observe isolated native filesystem fixtures; these examples do not establish process-level parser or exit behavior.

The assembled CLI parses root and typed selectors in the chosen directory, returns equal full documents, and reports completed-query process exits for a conflict and a partial batch containing an exact miss.

## Verification

- [Acceptance platform checks in local-inspection-preserves-request-outcomes.test.ts](<../../packages/core/workspace-features/src/inspection/show/local-inspection-preserves-request-outcomes.test.ts>)
- [Additional process checks in local-inspection.e2e.test.ts](<../../apps/cli-e2e/src/local-inspection.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/show/preserves-request-outcomes.requirement.spec.md#local-inspection-preserves-each-exact-request-and-deduplicates-subjects>)
