---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/instructions/disable/preview-is-pure.requirement.spec.md#instruction-management-disable-preview-describes-the-removals-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Instruction management disable preview describes the removals without changing any state

## Statement

When instructions disable runs in preview mode for a workspace with managed instruction files, it shall report the recorded choice and owned aliases it would remove with a previewed outcome and shall not change settings, alias files, ignore regions, or any other workspace state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/instructions/disable/preview-is-pure`.

- [`cli/instructions/disable/removes-only-owned-aliases`](<cli-instructions-disable-removes-only-owned-aliases.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Open questions

A preview whose request is already satisfied settles as a no-op here because the instructions use case detects 'already current' before planning, while install's satisfied preview reports 'previewed'. The plan-family decision at workspace-operations — whether every planner settles the satisfied case before planning — determines which outcome this example asserts; until then it records current behaviour.

## Verification

- [Platform checks in disable-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/configuration/instructions/disable-preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/instructions/disable/preview-is-pure.requirement.spec.md#instruction-management-disable-preview-describes-the-removals-without-changing-any-state>)
