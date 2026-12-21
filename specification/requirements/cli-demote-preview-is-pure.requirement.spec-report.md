---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/demote/preview-is-pure.requirement.spec.md#demote-preview-describes-the-replacement-without-performing-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Demote preview describes the replacement without performing it

## Statement

When demote runs in preview mode, it shall report the replacement it would apply with a previewed outcome naming the demotion unit and the workspace-authority risk it carries, and shall not change settings, the lockfile, authored content, or agent projections; and when the named target is not workspace authored it shall report the conflict and change nothing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/demote/preview-is-pure`.

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/lifecycle/demote/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/demote/preview-is-pure.requirement.spec.md#demote-preview-describes-the-replacement-without-performing-it>)
