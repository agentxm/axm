---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/preview-is-pure.requirement.spec.md#install-preview-describes-the-plan-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Install preview describes the plan without changing any state

## Statement

When an install of any extension type runs in preview mode, it shall not change settings, the lockfile, canonical content, or agent projections; when the request passes the applicable checks and requires workspace changes, it shall report the planned closure with a previewed outcome, including any publisher change the acceptance would make; and when the requested source cannot be resolved or configured readers require incompatible representations of a shared native target, it shall report the problem and still change nothing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Fewer unexpected changes](<../jobs/bring-a-new-capability-into-my-work.job.spec-report.md#fewer-unexpected-changes>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/install/preview-is-pure`.

- Supersedes `cli/hooks/install/preview-is-pure`.
- Supersedes `cli/knowledge/install/preview-is-pure`.
- Supersedes `cli/mcps/install/preview-is-pure`.
- Supersedes `cli/packs/install/preview-is-pure`.
- Supersedes `cli/rules/install/preview-is-pure`.
- Supersedes `cli/skills/install/preview-is-pure`.
- Supersedes `cli/subagents/install/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/preview-is-pure.test.ts>)

## Related specifications

**Feature**

- [Review and install extensions](<../features/review-and-install-extensions.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/install/preview-is-pure.requirement.spec.md#install-preview-describes-the-plan-without-changing-any-state>)
