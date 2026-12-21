---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/show/explains-independent-retention.requirement.spec.md#local-inspection-distinguishes-desired-routes-shared-consumers-and-accepted-records"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local inspection distinguishes desired routes, shared consumers, and accepted records

## Statement

Local inspection shall report every established direct and Pack retention route and shared package consumer independently, without treating an accepted-only record as desired or physically present.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/show/explains-independent-retention`.

## Evidence

Platform checks using example (per-change).

Real workspace readers join isolated authored Pack manifests, declarations and accepted rows; examples observe emitted facts without reconstructing private lock keys.

## Verification

- [Platform checks in local-inspection-explains-independent-retention.test.ts](<../../packages/core/workspace-features/src/inspection/show/local-inspection-explains-independent-retention.test.ts>)

---

[View source](<../../specs/requirements/cli/show/explains-independent-retention.requirement.spec.md#local-inspection-distinguishes-desired-routes-shared-consumers-and-accepted-records>)
