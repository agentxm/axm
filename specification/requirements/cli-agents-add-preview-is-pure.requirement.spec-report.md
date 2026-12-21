---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agents/add/preview-is-pure.requirement.spec.md#agent-add-preview-describes-the-new-membership-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Agent add preview describes the new membership without changing any state

## Statement

When agents add runs in preview mode for a coding agent the workspace does not yet configure, it shall report the membership and realized outputs it would apply with a previewed outcome and shall not change settings, the lockfile, canonical content, or any agent's outputs.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/agents/add/preview-is-pure`.

- [`cli/agents/add/records-membership-and-realizes-outputs`](<cli-agents-add-records-membership-and-realizes-outputs.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Platform checks in add-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/configuration/membership/add-preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/agents/add/preview-is-pure.requirement.spec.md#agent-add-preview-describes-the-new-membership-without-changing-any-state>)
